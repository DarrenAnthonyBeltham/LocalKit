import {
  prepareOcrCanvases,
  releaseOcrWorker,
  runSmartDualPassOcr,
  type SmartOcrResult,
} from '../../lib/ocr-engine';

export { releaseOcrWorker };

export interface PreprocessedReceipt {
  previewUrl: string;
  ocrPreviewUrl: string;
  colorCanvas: HTMLCanvasElement;
  flatCanvas: HTMLCanvasElement;
  sauvolaCanvas: HTMLCanvasElement;
  deskewDeg: number;
}

async function rasterizePdfFirstPageToImageFile(file: File): Promise<File> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await loadingTask.promise;
    const page = await doc.getPage(1);
    const canvas = document.createElement('canvas');
    try {
      const viewport = page.getViewport({ scale: 2.2 });
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable for PDF receipt.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (res) => (res ? resolve(res) : reject(new Error('Failed to render PDF receipt page.'))),
          'image/png'
        );
      });
      return new File([blob], file.name.replace(/\.pdf$/i, '.png'), { type: 'image/png' });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
}

export async function preprocessReceiptForOcr(
  file: File,
  rotationDeg: 0 | 90 | 180 | 270,
  autoCrop = true
): Promise<PreprocessedReceipt> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const imageFile = isPdf ? await rasterizePdfFirstPageToImageFile(file) : file;
  const prepared = await prepareOcrCanvases(imageFile, {
    rotationDeg,
    autoCrop: isPdf ? false : autoCrop,
    autoDeskew: !isPdf,
  });

  return {
    previewUrl: prepared.previewUrl,
    ocrPreviewUrl: prepared.ocrPreviewUrl,
    colorCanvas: prepared.colorCanvas,
    flatCanvas: prepared.flatCanvas,
    sauvolaCanvas: prepared.sauvolaCanvas,
    deskewDeg: prepared.deskewDeg,
  };
}

export async function scanReceiptSmart(
  flatCanvas: HTMLCanvasElement,
  sauvolaCanvas: HTMLCanvasElement,
  deskewDeg: number,
  onProgress: (percent: number, stage: string) => void,
  colorCanvas?: HTMLCanvasElement
): Promise<SmartOcrResult> {
  return runSmartDualPassOcr(flatCanvas, sauvolaCanvas, deskewDeg, onProgress, colorCanvas, 'receipt');
}

export async function generateSampleReceiptPngFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 680;
  canvas.height = 820;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#111113';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('CORE BISTRO & COFFEE', 135, 72);

  ctx.font = '20px monospace';
  ctx.fillText('420 Market Street, Suite 4', 175, 108);
  ctx.fillText('-------------------------------------------', 44, 150);

  const lines: Array<[string, string, number]> = [
    ['2x Truffle Mushroom Pasta', '36.00', 202],
    ['1x Grilled Atlantic Salmon', '28.00', 252],
    ['2x Iced Matcha Latte', '13.00', 302],
    ['1x Rosemary Garlic Bread', '8.50', 352],
    ['1x Tiramisu Slice', '9.50', 402],
  ];

  ctx.font = '21px monospace';
  for (const [label, price, y] of lines) {
    ctx.fillText(label, 44, y);
    const pw = ctx.measureText(price).width;
    ctx.fillText(price, canvas.width - 44 - pw, y);
  }

  ctx.fillText('-------------------------------------------', 44, 452);

  const totals: Array<[string, string, number, boolean]> = [
    ['Subtotal', '95.00', 502, false],
    ['Tax (10%)', '9.50', 548, false],
    ['Service Charge (5%)', '4.75', 594, false],
    ['Tip', '5.00', 640, false],
    ['TOTAL', '114.25', 706, true],
  ];

  for (const [label, val, y, isBold] of totals) {
    ctx.font = isBold ? 'bold 26px monospace' : '21px monospace';
    ctx.fillText(label, 44, y);
    const vw = ctx.measureText(val).width;
    ctx.fillText(val, canvas.width - 44 - vw, y);
  }

  ctx.font = '18px monospace';
  ctx.fillText('Thank you for dining with us!', 182, 774);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('Failed to create sample receipt.'))),
      'image/png'
    );
  });
  canvas.width = 0;
  canvas.height = 0;

  return new File([blob], 'sample-bistro-receipt.png', { type: 'image/png' });
}
