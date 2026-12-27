import QRCode from 'qrcode';
import type { QrStyleConfig } from './types';
import { normalizeHexColor } from './vcard';

const ACCEPTED_LOGO_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
]);

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([new Uint8Array(bytes)], { type: mime });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export async function processUploadedLogoFile(file: File): Promise<string> {
  if (!ACCEPTED_LOGO_MIME.has(file.type) && !/\.(png|jpe?g|webp|svg|gif)$/i.test(file.name)) {
    throw new Error('Unsupported logo format. Please use PNG, JPG, WebP, or SVG.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Logo image exceeds 10 MB limit.');
  }

  const targetSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function' && file.type !== 'image/svg+xml') {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(targetSize / bitmap.width, targetSize / bitmap.height);
      const drawW = bitmap.width * scale;
      const drawH = bitmap.height * scale;
      const drawX = (targetSize - drawW) / 2;
      const drawY = (targetSize - drawH) / 2;
      ctx.clearRect(0, 0, targetSize, targetSize);
      ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);
      return canvas.toDataURL('image/png');
    }

    objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode uploaded logo image.'));
      el.src = objectUrl as string;
    });

    const naturalW = img.naturalWidth || targetSize;
    const naturalH = img.naturalHeight || targetSize;
    const scale = Math.min(targetSize / naturalW, targetSize / naturalH);
    const drawW = naturalW * scale;
    const drawH = naturalH * scale;
    const drawX = (targetSize - drawW) / 2;
    const drawY = (targetSize - drawH) / 2;
    ctx.clearRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    return canvas.toDataURL('image/png');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (bitmap) {
      bitmap.close();
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function getEffectiveQrColors(
  style: QrStyleConfig,
  isPro: boolean
): { dark: string; light: string } {
  if (!isPro) {
    return { dark: '#09090b', light: '#ffffff' };
  }
  return {
    dark: normalizeHexColor(style.fgColor, '#09090b'),
    light: normalizeHexColor(style.bgColor, '#ffffff'),
  };
}

export function getEffectiveErrorLevel(style: QrStyleConfig, isPro: boolean): 'M' | 'Q' | 'H' {
  if (isPro && style.logoDataUrl) {
    return 'H';
  }
  return style.errorCorrection;
}

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  payload: string,
  style: QrStyleConfig,
  sizePx: number,
  isPro: boolean
): Promise<void> {
  const colors = getEffectiveQrColors(style, isPro);
  const errorCorrectionLevel = getEffectiveErrorLevel(style, isPro);

  await QRCode.toCanvas(canvas, payload, {
    width: sizePx,
    margin: 2,
    errorCorrectionLevel,
    color: {
      dark: colors.dark,
      light: colors.light,
    },
  });

  if (isPro && style.logoDataUrl) {
    const logoBlob = dataUrlToBlob(style.logoDataUrl);
    if (!logoBlob) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(logoBlob);
      const ratio = Math.min(0.28, Math.max(0.14, style.logoScale));
      const logoSize = Math.round(canvas.width * ratio);
      const pad = Math.max(4, Math.round(logoSize * 0.14));
      const boxSize = logoSize + pad * 2;
      const boxX = Math.round((canvas.width - boxSize) / 2);
      const boxY = Math.round((canvas.height - boxSize) / 2);

      ctx.save();
      drawRoundedRectPath(ctx, boxX, boxY, boxSize, boxSize, Math.max(6, Math.round(boxSize * 0.16)));
      ctx.fillStyle = colors.light;
      ctx.fill();
      ctx.lineWidth = Math.max(1, Math.round(canvas.width * 0.004));
      ctx.strokeStyle = colors.dark;
      ctx.globalAlpha = 0.15;
      ctx.stroke();
      ctx.restore();

      const imgX = Math.round((canvas.width - logoSize) / 2);
      const imgY = Math.round((canvas.height - logoSize) / 2);
      ctx.drawImage(bitmap, imgX, imgY, logoSize, logoSize);
    } finally {
      if (bitmap) {
        bitmap.close();
      }
    }
  }
}

export async function generateQrPngBytes(
  payload: string,
  style: QrStyleConfig,
  isPro: boolean,
  sizePx = 1024
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  try {
    await renderQrToCanvas(canvas, payload, style, sizePx, isPro);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      throw new Error('Failed to encode QR PNG image.');
    }
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function generateQrPngBlob(
  payload: string,
  style: QrStyleConfig,
  isPro: boolean,
  sizePx = 1024
): Promise<Blob> {
  const bytes = await generateQrPngBytes(payload, style, isPro, sizePx);
  return new Blob([new Uint8Array(bytes)], { type: 'image/png' });
}

export async function generateQrSvgString(
  payload: string,
  style: QrStyleConfig,
  isPro: boolean
): Promise<string> {
  const colors = getEffectiveQrColors(style, isPro);
  const errorCorrectionLevel = getEffectiveErrorLevel(style, isPro);

  const svg = await QRCode.toString(payload, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel,
    color: {
      dark: colors.dark,
      light: colors.light,
    },
  });

  if (!isPro || !style.logoDataUrl) {
    return svg;
  }

  const viewBoxMatch = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
  const size = viewBoxMatch ? Number(viewBoxMatch[1]) : 41;
  const ratio = Math.min(0.28, Math.max(0.14, style.logoScale));
  const logoSize = size * ratio;
  const pad = logoSize * 0.14;
  const boxSize = logoSize + pad * 2;
  const boxPos = (size - boxSize) / 2;
  const logoPos = (size - logoSize) / 2;
  const radius = boxSize * 0.16;

  const overlay = [
    `<rect x="${boxPos.toFixed(2)}" y="${boxPos.toFixed(2)}" width="${boxSize.toFixed(2)}" height="${boxSize.toFixed(2)}" rx="${radius.toFixed(2)}" fill="${colors.light}" stroke="${colors.dark}" stroke-opacity="0.15" stroke-width="${(size * 0.004).toFixed(3)}" />`,
    `<image href="${style.logoDataUrl}" x="${logoPos.toFixed(2)}" y="${logoPos.toFixed(2)}" width="${logoSize.toFixed(2)}" height="${logoSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`,
  ].join('');

  return svg.replace('</svg>', `${overlay}</svg>`);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
