import { getTodayIso, type ExpenseCategory, type ReceiptEntry } from './types';

const MAX_RECEIPT_DIMENSION = 1400;

export interface ProcessedReceiptImage {
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name);
}

export function inferMerchantFromFilename(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Receipt Merchant';
  return base.slice(0, 48);
}

export async function processReceiptImage(file: File): Promise<ProcessedReceiptImage> {
  if (!isSupportedImageFile(file)) {
    throw new Error(`Unsupported file "${file.name}". Please upload JPG, PNG, WebP, or AVIF images.`);
  }

  if (typeof createImageBitmap === 'function' && file.type !== 'image/svg+xml') {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_RECEIPT_DIMENSION / Math.max(bitmap.width, bitmap.height, 1));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas for receipt decoding.');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      return {
        imageDataUrl: canvas.toDataURL('image/jpeg', 0.86),
        imageWidth: width,
        imageHeight: height,
      };
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode receipt image "${file.name}".`));
      el.src = objectUrl;
    });
    const naturalW = img.naturalWidth || 800;
    const naturalH = img.naturalHeight || 1000;
    const scale = Math.min(1, MAX_RECEIPT_DIMENSION / Math.max(naturalW, naturalH, 1));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas for receipt decoding.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return {
      imageDataUrl: canvas.toDataURL('image/jpeg', 0.86),
      imageWidth: width,
      imageHeight: height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderSampleReceiptCanvas(
  merchant: string,
  date: string,
  category: ExpenseCategory,
  lines: Array<[string, string]>,
  total: string
): ProcessedReceiptImage {
  const width = 560;
  const height = 740;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { imageDataUrl: '', imageWidth: 0, imageHeight: 0 };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(merchant.toUpperCase(), 48, 80);

  ctx.fillStyle = '#52525b';
  ctx.font = '16px monospace';
  ctx.fillText(`DATE: ${date}`, 48, 120);
  ctx.fillText(`CATEGORY: ${category.toUpperCase()}`, 48, 146);

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(48, 174);
  ctx.lineTo(width - 48, 174);
  ctx.stroke();

  let y = 224;
  ctx.font = '18px monospace';
  for (const [label, price] of lines) {
    ctx.fillStyle = '#18181b';
    ctx.fillText(label, 48, y);
    const textW = ctx.measureText(price).width;
    ctx.fillText(price, width - 48 - textW, y);
    y += 42;
  }

  ctx.strokeStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(48, y + 16);
  ctx.lineTo(width - 48, y + 16);
  ctx.stroke();

  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('TOTAL PAID', 48, y + 66);
  const totalW = ctx.measureText(total).width;
  ctx.fillText(total, width - 48 - totalW, y + 66);

  ctx.fillStyle = '#71717a';
  ctx.font = '14px monospace';
  ctx.fillText('LOCALKIT SAMPLE RECEIPT • VERIFIED', 48, height - 56);

  return {
    imageDataUrl: canvas.toDataURL('image/jpeg', 0.88),
    imageWidth: width,
    imageHeight: height,
  };
}

export function createSampleReceipts(): ReceiptEntry[] {
  const today = getTodayIso();
  const specs: Array<{
    merchant: string;
    category: ExpenseCategory;
    amount: number;
    notes: string;
    fileName: string;
    lines: Array<[string, string]>;
    totalLabel: string;
  }> = [
    {
      merchant: 'SBB CFF FFS Rail',
      category: 'Transport',
      amount: 84.5,
      notes: 'Zurich HB to Basel SBB return ticket',
      fileName: 'sbb-rail-ticket.jpg',
      lines: [
        ['1x 1st Class Return ZRH-BSL', '$78.00'],
        ['Seat Reservation', '$6.50'],
      ],
      totalLabel: '$84.50',
    },
    {
      merchant: 'Kronenhalle Bistro',
      category: 'Meals',
      amount: 62.0,
      notes: 'Client project kickoff lunch',
      fileName: 'kronenhalle-lunch.jpg',
      lines: [
        ['2x Business Lunch Menu', '$54.00'],
        ['2x Espresso & Mineral Water', '$8.00'],
      ],
      totalLabel: '$62.00',
    },
    {
      merchant: 'Cloudflare Registrar',
      category: 'Software',
      amount: 29.9,
      notes: 'Staging domain & DNS renewal',
      fileName: 'cloudflare-receipt.jpg',
      lines: [
        ['Domain Renewal (1 Year)', '$19.90'],
        ['Zone DNS Add-on', '$10.00'],
      ],
      totalLabel: '$29.90',
    },
  ];

  return specs.map((spec, index) => {
    const rendered = renderSampleReceiptCanvas(
      spec.merchant,
      today,
      spec.category,
      spec.lines,
      spec.totalLabel
    );
    return {
      id: `sample-rcpt-${index + 1}`,
      date: today,
      merchant: spec.merchant,
      category: spec.category,
      amount: spec.amount,
      notes: spec.notes,
      fileName: spec.fileName,
      imageDataUrl: rendered.imageDataUrl,
      imageWidth: rendered.imageWidth,
      imageHeight: rendered.imageHeight,
    };
  });
}
