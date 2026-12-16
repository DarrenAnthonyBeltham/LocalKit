export interface PreprocessedReceipt {
  previewUrl: string;
  ocrPreviewUrl: string;
  ocrCanvas: HTMLCanvasElement;
}

function findLongestSpan(arr: Float32Array, thresh: number): [number, number] {
  let bestStart = 0;
  let bestEnd = -1;
  let curStart = -1;

  for (let i = 0; i < arr.length; i += 1) {
    if (arr[i] >= thresh) {
      if (curStart < 0) curStart = i;
    } else if (curStart >= 0) {
      if (i - 1 - curStart > bestEnd - bestStart) {
        bestStart = curStart;
        bestEnd = i - 1;
      }
      curStart = -1;
    }
  }
  if (curStart >= 0 && arr.length - 1 - curStart > bestEnd - bestStart) {
    bestStart = curStart;
    bestEnd = arr.length - 1;
  }
  return [bestStart, bestEnd];
}

export function detectBrightPaperBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number } {
  const colRatio = new Float32Array(width);
  const rowRatio = new Float32Array(height);
  let brightTotal = 0;

  for (let y = 0; y < height; y += 1) {
    const rowOff = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = (rowOff + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum >= 140 && b >= 108) {
        colRatio[x] += 1 / height;
        rowRatio[y] += 1 / width;
        brightTotal += 1;
      }
    }
  }

  const totalPixels = width * height;
  if (brightTotal < totalPixels * 0.08 || brightTotal > totalPixels * 0.88) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const [x1, x2] = findLongestSpan(colRatio, 0.45);
  const [y1, y2] = findLongestSpan(rowRatio, 0.22);

  if (x2 <= x1 || y2 <= y1) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const cropW = x2 - x1 + 1;
  const cropH = y2 - y1 + 1;
  if (cropW < width * 0.16 || cropH < height * 0.2) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const trimX = Math.min(6, Math.round(cropW * 0.015));
  const fx = Math.min(width - 1, x1 + trimX);
  const fw = Math.max(20, cropW - trimX * 2);
  return { x: fx, y: y1, w: fw, h: cropH };
}

export function applyAdaptiveReceiptThreshold(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  const pixelCount = width * height;
  const gray = new Uint8Array(pixelCount);
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;

  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    const rowOff = y * width;
    const intRowOff = (y + 1) * stride;
    const intPrevOff = y * stride;
    for (let x = 0; x < width; x += 1) {
      const idx = (rowOff + x) * 4;
      const g = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      gray[rowOff + x] = g;
      rowSum += g;
      integral[intRowOff + x + 1] = integral[intPrevOff + x + 1] + rowSum;
    }
  }

  const radius = Math.max(20, Math.min(54, Math.round(width * 0.038)));

  for (let y = 0; y < height; y += 1) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    const rowOff = y * width;
    const iY1 = y1 * stride;
    const iY2 = (y2 + 1) * stride;

    for (let x = 0; x < width; x += 1) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[iY2 + x2 + 1] -
        integral[iY1 + x2 + 1] -
        integral[iY2 + x1] +
        integral[iY1 + x1];
      const localMean = sum / Math.max(1, area);
      const ratio = gray[rowOff + x] / Math.max(35, localMean);
      const outVal =
        ratio >= 0.94
          ? 255
          : Math.max(0, Math.min(255, Math.round(((ratio - 0.45) / 0.49) * 255)));

      const idx = (rowOff + x) * 4;
      data[idx] = outVal;
      data[idx + 1] = outVal;
      data[idx + 2] = outVal;
      data[idx + 3] = 255;
    }
  }
}

export async function preprocessReceiptForOcr(
  file: File,
  rotationDeg: 0 | 90 | 180 | 270,
  autoCrop = true
): Promise<PreprocessedReceipt> {
  if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.name)) {
    throw new Error('Please drop or select a valid receipt image (JPG, PNG, or WebP).');
  }

  const bitmap = await createImageBitmap(file);
  try {
    const swapAxes = rotationDeg === 90 || rotationDeg === 270;
    const rotW = swapAxes ? bitmap.height : bitmap.width;
    const rotH = swapAxes ? bitmap.width : bitmap.height;

    const workScale = Math.min(1, 1800 / Math.max(rotW, rotH, 1));
    const workW = Math.max(1, Math.round(rotW * workScale));
    const workH = Math.max(1, Math.round(rotH * workScale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const wCtx = workCanvas.getContext('2d');
    if (!wCtx) throw new Error('Canvas unavailable.');

    wCtx.fillStyle = '#FFFFFF';
    wCtx.fillRect(0, 0, workW, workH);
    wCtx.save();
    wCtx.translate(workW / 2, workH / 2);
    wCtx.rotate((rotationDeg * Math.PI) / 180);
    const drawW = swapAxes ? workH : workW;
    const drawH = swapAxes ? workW : workH;
    wCtx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
    wCtx.restore();

    const fullImgData = wCtx.getImageData(0, 0, workW, workH);
    const bounds = autoCrop
      ? detectBrightPaperBounds(fullImgData.data, workW, workH)
      : { x: 0, y: 0, w: workW, h: workH };

    const targetOcrW = Math.max(1216, Math.min(1600, Math.round(bounds.w * 4)));
    const targetOcrH = Math.max(1, Math.round((bounds.h * targetOcrW) / Math.max(1, bounds.w)));

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = Math.min(1100, targetOcrW);
    previewCanvas.height = Math.max(
      1,
      Math.round((bounds.h * previewCanvas.width) / Math.max(1, bounds.w))
    );
    const pCtx = previewCanvas.getContext('2d');
    if (!pCtx) throw new Error('Preview canvas unavailable.');
    pCtx.drawImage(
      workCanvas,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      0,
      0,
      previewCanvas.width,
      previewCanvas.height
    );

    const previewBlob = await new Promise<Blob>((resolve, reject) => {
      previewCanvas.toBlob(
        (res) => (res ? resolve(res) : reject(new Error('Failed to build preview.'))),
        'image/jpeg',
        0.9
      );
    });
    previewCanvas.width = 0;
    previewCanvas.height = 0;
    const previewUrl = URL.createObjectURL(previewBlob);

    const ocrCanvas = document.createElement('canvas');
    ocrCanvas.width = targetOcrW;
    ocrCanvas.height = targetOcrH;
    const oCtx = ocrCanvas.getContext('2d');
    if (!oCtx) {
      URL.revokeObjectURL(previewUrl);
      throw new Error('OCR canvas unavailable.');
    }

    oCtx.imageSmoothingEnabled = true;
    oCtx.imageSmoothingQuality = 'high';
    oCtx.drawImage(
      workCanvas,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      0,
      0,
      targetOcrW,
      targetOcrH
    );

    workCanvas.width = 0;
    workCanvas.height = 0;

    const ocrData = oCtx.getImageData(0, 0, targetOcrW, targetOcrH);
    applyAdaptiveReceiptThreshold(ocrData.data, targetOcrW, targetOcrH);
    oCtx.putImageData(ocrData, 0, 0);

    const ocrPreviewBlob = await new Promise<Blob>((resolve, reject) => {
      ocrCanvas.toBlob(
        (res) => (res ? resolve(res) : reject(new Error('Failed to render OCR preview.'))),
        'image/png'
      );
    });
    const ocrPreviewUrl = URL.createObjectURL(ocrPreviewBlob);

    return { previewUrl, ocrPreviewUrl, ocrCanvas };
  } finally {
    bitmap.close();
  }
}

export async function scanReceiptWithTesseract(
  canvas: HTMLCanvasElement,
  onProgress: (percent: number, stage: string) => void
): Promise<string> {
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      const pct = Math.round((msg.progress || 0) * 100);
      onProgress(pct, msg.status || 'Scanning receipt...');
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const result = await worker.recognize(canvas);
    return result.data.text || '';
  } finally {
    await worker.terminate();
  }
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
