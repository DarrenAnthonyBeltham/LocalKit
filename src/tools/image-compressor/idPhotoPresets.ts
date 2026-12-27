export type IdPhotoPresetId =
  | 'us-2x2'
  | 'eu-35x45'
  | 'id-3x4'
  | 'id-4x6'
  | 'linkedin-square'
  | 'linkedin-banner'
  | 'youtube-thumb'
  | 'ig-story'
  | 'x-header';

export type IdBackgroundId = 'none' | 'white' | 'blue' | 'red';

export type IdExportFormat = 'image/jpeg' | 'image/png';

export interface IdPhotoPreset {
  id: IdPhotoPresetId;
  label: string;
  shortSpec: string;
  widthPx: number;
  heightPx: number;
  printTileWidthPx: number;
  printTileHeightPx: number;
  dpiLabel: string;
  headTopRatio: number;
  headBottomRatio: number;
  eyeLineRatio: number;
  ovalWidthRatio: number;
  isSocial?: boolean;
}

export interface IdBackgroundOption {
  id: IdBackgroundId;
  label: string;
  hex: string | null;
  swatchClass: string;
}

export interface IdCropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface IdDrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PrintSheetLayout {
  sheetWidth: number;
  sheetHeight: number;
  tileWidth: number;
  tileHeight: number;
  cols: number;
  rows: number;
  copies: number;
  rotated: boolean;
  gapX: number;
  gapY: number;
  startX: number;
  startY: number;
}

export interface PrintSheetResult {
  blob: Blob;
  previewUrl: string;
  layout: PrintSheetLayout;
  format: IdExportFormat;
}

export const PRINT_SHEET_WIDTH = 1800;
export const PRINT_SHEET_HEIGHT = 1200;

export const ID_PHOTO_PRESETS: readonly IdPhotoPreset[] = [
  {
    id: 'us-2x2',
    label: '2x2 in US',
    shortSpec: '600×600 px • 300 DPI',
    widthPx: 600,
    heightPx: 600,
    printTileWidthPx: 600,
    printTileHeightPx: 600,
    dpiLabel: '300 DPI • 2×2 in',
    headTopRatio: 0.12,
    headBottomRatio: 0.72,
    eyeLineRatio: 0.38,
    ovalWidthRatio: 0.44,
  },
  {
    id: 'eu-35x45',
    label: '35x45 mm EU/Passport',
    shortSpec: '413×531 px • 300 DPI',
    widthPx: 413,
    heightPx: 531,
    printTileWidthPx: 413,
    printTileHeightPx: 531,
    dpiLabel: '300 DPI • 35×45 mm',
    headTopRatio: 0.09,
    headBottomRatio: 0.8,
    eyeLineRatio: 0.39,
    ovalWidthRatio: 0.56,
  },
  {
    id: 'id-3x4',
    label: '3x4 cm ID',
    shortSpec: '354×472 px • 300 DPI',
    widthPx: 354,
    heightPx: 472,
    printTileWidthPx: 354,
    printTileHeightPx: 472,
    dpiLabel: '300 DPI • 3×4 cm',
    headTopRatio: 0.1,
    headBottomRatio: 0.76,
    eyeLineRatio: 0.38,
    ovalWidthRatio: 0.54,
  },
  {
    id: 'id-4x6',
    label: '4x6 cm ID',
    shortSpec: '472×709 px • 300 DPI',
    widthPx: 472,
    heightPx: 709,
    printTileWidthPx: 472,
    printTileHeightPx: 709,
    dpiLabel: '300 DPI • 4×6 cm',
    headTopRatio: 0.1,
    headBottomRatio: 0.72,
    eyeLineRatio: 0.36,
    ovalWidthRatio: 0.56,
  },
  {
    id: 'linkedin-square',
    label: 'LinkedIn Square',
    shortSpec: '1000×1000 px • High-DPI',
    widthPx: 1000,
    heightPx: 1000,
    printTileWidthPx: 600,
    printTileHeightPx: 600,
    dpiLabel: 'High-DPI • 1:1',
    headTopRatio: 0.13,
    headBottomRatio: 0.7,
    eyeLineRatio: 0.38,
    ovalWidthRatio: 0.44,
  },
  {
    id: 'linkedin-banner',
    label: 'LinkedIn Banner',
    shortSpec: '1584×396 px • 4:1',
    widthPx: 1584,
    heightPx: 396,
    printTileWidthPx: 1200,
    printTileHeightPx: 300,
    dpiLabel: 'Social • 4:1',
    headTopRatio: 0.2,
    headBottomRatio: 0.8,
    eyeLineRatio: 0.5,
    ovalWidthRatio: 0.4,
    isSocial: true,
  },
  {
    id: 'youtube-thumb',
    label: 'YouTube Thumbnail',
    shortSpec: '1280×720 px • 16:9',
    widthPx: 1280,
    heightPx: 720,
    printTileWidthPx: 1280,
    printTileHeightPx: 720,
    dpiLabel: 'Social • 16:9',
    headTopRatio: 0.15,
    headBottomRatio: 0.85,
    eyeLineRatio: 0.5,
    ovalWidthRatio: 0.4,
    isSocial: true,
  },
  {
    id: 'ig-story',
    label: 'Story / Vertical',
    shortSpec: '1080×1920 px • 9:16',
    widthPx: 1080,
    heightPx: 1920,
    printTileWidthPx: 600,
    printTileHeightPx: 1067,
    dpiLabel: 'Social • 9:16',
    headTopRatio: 0.15,
    headBottomRatio: 0.85,
    eyeLineRatio: 0.5,
    ovalWidthRatio: 0.4,
    isSocial: true,
  },
  {
    id: 'x-header',
    label: 'X / Twitter Header',
    shortSpec: '1500×500 px • 3:1',
    widthPx: 1500,
    heightPx: 500,
    printTileWidthPx: 1200,
    printTileHeightPx: 400,
    dpiLabel: 'Social • 3:1',
    headTopRatio: 0.2,
    headBottomRatio: 0.8,
    eyeLineRatio: 0.5,
    ovalWidthRatio: 0.4,
    isSocial: true,
  },
];

export const ID_BACKGROUND_OPTIONS: readonly IdBackgroundOption[] = [
  {
    id: 'none',
    label: 'Original / None',
    hex: null,
    swatchClass: 'bg-zinc-200 dark:bg-zinc-800',
  },
  {
    id: 'white',
    label: 'White',
    hex: '#FFFFFF',
    swatchClass: 'bg-white',
  },
  {
    id: 'blue',
    label: 'Passport Blue',
    hex: '#3B82F6',
    swatchClass: 'bg-[#3B82F6]',
  },
  {
    id: 'red',
    label: 'ID Red',
    hex: '#DC2626',
    swatchClass: 'bg-[#DC2626]',
  },
];

export const DEFAULT_ID_CROP: IdCropState = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
};

export function getPresetById(id: IdPhotoPresetId): IdPhotoPreset {
  return ID_PHOTO_PRESETS.find((preset) => preset.id === id) ?? ID_PHOTO_PRESETS[0];
}

export function getBackgroundById(id: IdBackgroundId): IdBackgroundOption {
  return ID_BACKGROUND_OPTIONS.find((opt) => opt.id === id) ?? ID_BACKGROUND_OPTIONS[0];
}

export function computeIdPhotoDrawRect(
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): IdDrawRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const baseScale = Math.max(outW / safeSrcW, outH / safeSrcH);
  const drawW = safeSrcW * baseScale * zoom;
  const drawH = safeSrcH * baseScale * zoom;
  const x = (outW - drawW) / 2 + offsetX * outW;
  const y = (outH - drawH) / 2 + offsetY * outH;
  return { x, y, w: drawW, h: drawH };
}

export function clampCropOffsets(
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  allowMargins: boolean
): { offsetX: number; offsetY: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const baseScale = Math.max(outW / safeSrcW, outH / safeSrcH);
  const drawW = safeSrcW * baseScale * zoom;
  const drawH = safeSrcH * baseScale * zoom;

  if (!allowMargins && drawW >= outW && drawH >= outH) {
    const maxOffsetX = (drawW - outW) / (2 * outW);
    const maxOffsetY = (drawH - outH) / (2 * outH);
    return {
      offsetX: Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX)),
      offsetY: Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY)),
    };
  }

  const maxPanX = 0.65;
  const maxPanY = 0.65;
  return {
    offsetX: Math.max(-maxPanX, Math.min(maxPanX, offsetX)),
    offsetY: Math.max(-maxPanY, Math.min(maxPanY, offsetY)),
  };
}

function keyBackdropImageData(imageData: ImageData, tolerance: number): void {
  const { width, height, data } = imageData;
  if (width < 4 || height < 4) return;

  const samplesR: number[] = [];
  const samplesG: number[] = [];
  const samplesB: number[] = [];

  const stepX = Math.max(1, Math.floor(width / 24));
  for (let x = 0; x < width; x += stepX) {
    const idx = x * 4;
    if (data[idx + 3] > 200) {
      samplesR.push(data[idx]);
      samplesG.push(data[idx + 1]);
      samplesB.push(data[idx + 2]);
    }
  }

  const upperEdgeH = Math.floor(height * 0.55);
  const stepY = Math.max(1, Math.floor(upperEdgeH / 16));
  for (let y = 0; y < upperEdgeH; y += stepY) {
    const leftIdx = y * width * 4;
    if (data[leftIdx + 3] > 200) {
      samplesR.push(data[leftIdx]);
      samplesG.push(data[leftIdx + 1]);
      samplesB.push(data[leftIdx + 2]);
    }
    const rightIdx = (y * width + (width - 1)) * 4;
    if (data[rightIdx + 3] > 200) {
      samplesR.push(data[rightIdx]);
      samplesG.push(data[rightIdx + 1]);
      samplesB.push(data[rightIdx + 2]);
    }
  }

  if (samplesR.length === 0) return;

  const avgR = samplesR.reduce((a, b) => a + b, 0) / samplesR.length;
  const avgG = samplesG.reduce((a, b) => a + b, 0) / samplesG.length;
  const avgB = samplesB.reduce((a, b) => a + b, 0) / samplesB.length;

  const totalPixels = width * height;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const maxDistSq = tolerance * tolerance * 3;
  const softDistSq = maxDistSq * 0.55;

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    const i = p * 4;
    const dr = data[i] - avgR;
    const dg = data[i + 1] - avgG;
    const db = data[i + 2] - avgB;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq <= maxDistSq) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x += 1) {
    trySeed(x, 0);
  }
  for (let y = 0; y < Math.floor(height * 0.8); y += 1) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;

    const i = p * 4;
    const dr = data[i] - avgR;
    const dg = data[i + 1] - avgG;
    const db = data[i + 2] - avgB;
    const distSq = dr * dr + dg * dg + db * db;

    if (distSq <= softDistSq) {
      data[i + 3] = 0;
    } else {
      const ratio = (distSq - softDistSq) / Math.max(1, maxDistSq - softDistSq);
      data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, ratio)));
    }

    if (x > 0) trySeed(x - 1, y);
    if (x < width - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < height - 1) trySeed(x, y + 1);
  }
}

export function buildPreparedSourceCanvas(
  bitmap: ImageBitmap,
  rotationDeg: 0 | 90 | 180 | 270,
  maxDimension: number | null,
  backdropKeyEnabled: boolean,
  backdropSensitivity: number
): HTMLCanvasElement {
  const rotatedW = rotationDeg % 180 === 0 ? bitmap.width : bitmap.height;
  const rotatedH = rotationDeg % 180 === 0 ? bitmap.height : bitmap.width;

  let scale = 1;
  if (maxDimension && Math.max(rotatedW, rotatedH) > maxDimension) {
    scale = maxDimension / Math.max(rotatedW, rotatedH);
  }

  const outW = Math.max(1, Math.round(rotatedW * scale));
  const outH = Math.max(1, Math.round(rotatedH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  const drawW = rotationDeg % 180 === 0 ? outW : outH;
  const drawH = rotationDeg % 180 === 0 ? outH : outW;
  ctx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (backdropKeyEnabled) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    keyBackdropImageData(imgData, backdropSensitivity);
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

export function drawIdPhotoToCanvas(
  source: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  outW: number,
  outH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  backgroundHex: string | null,
  opaqueFallbackHex: string | null = null
): void {
  targetCanvas.width = outW;
  targetCanvas.height = outH;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.clearRect(0, 0, outW, outH);
  const fill = backgroundHex ?? opaqueFallbackHex;
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, outW, outH);
  }

  const rect = computeIdPhotoDrawRect(
    source.width,
    source.height,
    outW,
    outH,
    zoom,
    offsetX,
    offsetY
  );
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h);
}

async function canvasToExportBlob(
  canvas: HTMLCanvasElement,
  format: IdExportFormat,
  quality = 0.95
): Promise<Blob> {
  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode ID photo.'));
          return;
        }
        resolve(blob);
      },
      format,
      quality
    );
  });

  if (format !== 'image/jpeg') {
    return rawBlob;
  }

  const bytes = new Uint8Array(await rawBlob.arrayBuffer());
  if (
    bytes.length >= 18 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    bytes[6] === 0x4a &&
    bytes[7] === 0x46 &&
    bytes[8] === 0x49 &&
    bytes[9] === 0x46 &&
    bytes[10] === 0x00
  ) {
    bytes[13] = 1;
    bytes[14] = 0x01;
    bytes[15] = 0x2c;
    bytes[16] = 0x01;
    bytes[17] = 0x2c;
  }
  return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });
}

export async function renderIdPhotoExportBlob(
  file: File,
  preset: IdPhotoPreset,
  crop: IdCropState,
  backgroundId: IdBackgroundId,
  format: IdExportFormat,
  backdropKeyEnabled: boolean,
  backdropSensitivity: number
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let prepared: HTMLCanvasElement | null = null;
  let outCanvas: HTMLCanvasElement | null = null;
  try {
    prepared = buildPreparedSourceCanvas(
      bitmap,
      crop.rotationDeg,
      backdropKeyEnabled ? 1600 : null,
      backdropKeyEnabled,
      backdropSensitivity
    );
    const bgHex = getBackgroundById(backgroundId).hex;
    outCanvas = document.createElement('canvas');
    drawIdPhotoToCanvas(
      prepared,
      outCanvas,
      preset.widthPx,
      preset.heightPx,
      crop.zoom,
      crop.offsetX,
      crop.offsetY,
      bgHex,
      format === 'image/jpeg' ? '#FFFFFF' : null
    );
    return await canvasToExportBlob(outCanvas, format, 0.95);
  } finally {
    if (prepared) {
      prepared.width = 0;
      prepared.height = 0;
    }
    if (outCanvas) {
      outCanvas.width = 0;
      outCanvas.height = 0;
    }
    bitmap.close();
  }
}

export function computePrintSheetLayout(
  tileWidth: number,
  tileHeight: number
): PrintSheetLayout {
  const uprightCols = Math.max(1, Math.floor(PRINT_SHEET_WIDTH / tileWidth));
  const uprightRows = Math.max(1, Math.floor(PRINT_SHEET_HEIGHT / tileHeight));
  const uprightCopies = uprightCols * uprightRows;

  const rotCols = Math.max(1, Math.floor(PRINT_SHEET_WIDTH / tileHeight));
  const rotRows = Math.max(1, Math.floor(PRINT_SHEET_HEIGHT / tileWidth));
  const rotCopies = rotCols * rotRows;

  const rotated = rotCopies > uprightCopies;
  const usedTileW = rotated ? tileHeight : tileWidth;
  const usedTileH = rotated ? tileWidth : tileHeight;
  const cols = rotated ? rotCols : uprightCols;
  const rows = rotated ? rotRows : uprightRows;
  const copies = cols * rows;

  const spareX = PRINT_SHEET_WIDTH - cols * usedTileW;
  const spareY = PRINT_SHEET_HEIGHT - rows * usedTileH;

  const gapX = cols > 1 && spareX >= (cols - 1) * 16 ? 16 : 0;
  const gapY = rows > 1 && spareY >= (rows - 1) * 16 ? 16 : 0;

  const gridW = cols * usedTileW + (cols - 1) * gapX;
  const gridH = rows * usedTileH + (rows - 1) * gapY;
  const startX = Math.floor((PRINT_SHEET_WIDTH - gridW) / 2);
  const startY = Math.floor((PRINT_SHEET_HEIGHT - gridH) / 2);

  return {
    sheetWidth: PRINT_SHEET_WIDTH,
    sheetHeight: PRINT_SHEET_HEIGHT,
    tileWidth: usedTileW,
    tileHeight: usedTileH,
    cols,
    rows,
    copies,
    rotated,
    gapX,
    gapY,
    startX,
    startY,
  };
}

export async function renderPrintSheet(
  file: File,
  preset: IdPhotoPreset,
  crop: IdCropState,
  backgroundId: IdBackgroundId,
  format: IdExportFormat,
  backdropKeyEnabled: boolean,
  backdropSensitivity: number
): Promise<PrintSheetResult> {
  const bitmap = await createImageBitmap(file);
  let prepared: HTMLCanvasElement | null = null;
  let tileCanvas: HTMLCanvasElement | null = null;
  let sheetCanvas: HTMLCanvasElement | null = null;
  try {
    prepared = buildPreparedSourceCanvas(
      bitmap,
      crop.rotationDeg,
      backdropKeyEnabled ? 1600 : null,
      backdropKeyEnabled,
      backdropSensitivity
    );
    const bgHex = getBackgroundById(backgroundId).hex;

    tileCanvas = document.createElement('canvas');
    drawIdPhotoToCanvas(
      prepared,
      tileCanvas,
      preset.printTileWidthPx,
      preset.printTileHeightPx,
      crop.zoom,
      crop.offsetX,
      crop.offsetY,
      bgHex,
      '#FFFFFF'
    );

    const layout = computePrintSheetLayout(
      preset.printTileWidthPx,
      preset.printTileHeightPx
    );

    sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = layout.sheetWidth;
    sheetCanvas.height = layout.sheetHeight;
    const ctx = sheetCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, layout.sheetWidth, layout.sheetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (let r = 0; r < layout.rows; r += 1) {
      for (let c = 0; c < layout.cols; c += 1) {
        const x = layout.startX + c * (layout.tileWidth + layout.gapX);
        const y = layout.startY + r * (layout.tileHeight + layout.gapY);

        if (layout.rotated) {
          ctx.save();
          ctx.translate(x + layout.tileWidth / 2, y + layout.tileHeight / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(
            tileCanvas,
            -preset.printTileWidthPx / 2,
            -preset.printTileHeightPx / 2,
            preset.printTileWidthPx,
            preset.printTileHeightPx
          );
          ctx.restore();
        } else {
          ctx.drawImage(tileCanvas, x, y, layout.tileWidth, layout.tileHeight);
        }
      }
    }

    const drawCutLine = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.lineDashOffset = 7;
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.75)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    };

    for (let r = 0; r < layout.rows; r += 1) {
      for (let c = 0; c < layout.cols; c += 1) {
        const x = layout.startX + c * (layout.tileWidth + layout.gapX);
        const y = layout.startY + r * (layout.tileHeight + layout.gapY);
        const right = x + layout.tileWidth;
        const bottom = y + layout.tileHeight;

        drawCutLine(x + 0.5, y + 0.5, right - 0.5, y + 0.5);
        drawCutLine(x + 0.5, bottom - 0.5, right - 0.5, bottom - 0.5);
        drawCutLine(x + 0.5, y + 0.5, x + 0.5, bottom - 0.5);
        drawCutLine(right - 0.5, y + 0.5, right - 0.5, bottom - 0.5);
      }
    }

    const tickLen = 14;
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < layout.rows; r += 1) {
      for (let c = 0; c < layout.cols; c += 1) {
        const x = layout.startX + c * (layout.tileWidth + layout.gapX);
        const y = layout.startY + r * (layout.tileHeight + layout.gapY);
        const right = x + layout.tileWidth;
        const bottom = y + layout.tileHeight;

        if (x >= tickLen) {
          ctx.beginPath();
          ctx.moveTo(x - tickLen, y + 0.5);
          ctx.lineTo(x - 3, y + 0.5);
          ctx.moveTo(x - tickLen, bottom - 0.5);
          ctx.lineTo(x - 3, bottom - 0.5);
          ctx.stroke();
        }
        if (layout.sheetWidth - right >= tickLen) {
          ctx.beginPath();
          ctx.moveTo(right + 3, y + 0.5);
          ctx.lineTo(right + tickLen, y + 0.5);
          ctx.moveTo(right + 3, bottom - 0.5);
          ctx.lineTo(right + tickLen, bottom - 0.5);
          ctx.stroke();
        }
        if (y >= tickLen) {
          ctx.beginPath();
          ctx.moveTo(x + 0.5, y - tickLen);
          ctx.lineTo(x + 0.5, y - 3);
          ctx.moveTo(right - 0.5, y - tickLen);
          ctx.lineTo(right - 0.5, y - 3);
          ctx.stroke();
        }
        if (layout.sheetHeight - bottom >= tickLen) {
          ctx.beginPath();
          ctx.moveTo(x + 0.5, bottom + 3);
          ctx.lineTo(x + 0.5, bottom + tickLen);
          ctx.moveTo(right - 0.5, bottom + 3);
          ctx.lineTo(right - 0.5, bottom + tickLen);
          ctx.stroke();
        }
      }
    }

    const spareBottom = layout.sheetHeight - (layout.startY + layout.rows * layout.tileHeight + (layout.rows - 1) * layout.gapY);
    if (spareBottom >= 26) {
      ctx.fillStyle = '#52525B';
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `LOCALKIT 4x6 PRINT SHEET • 300 DPI (1800x1200) • ${preset.label.toUpperCase()} • ${layout.copies} COPIES`,
        layout.sheetWidth / 2,
        layout.sheetHeight - 10
      );
    }

    const blob = await canvasToExportBlob(sheetCanvas, format, 0.95);
    const previewUrl = URL.createObjectURL(blob);
    return { blob, previewUrl, layout, format };
  } finally {
    if (prepared) {
      prepared.width = 0;
      prepared.height = 0;
    }
    if (tileCanvas) {
      tileCanvas.width = 0;
      tileCanvas.height = 0;
    }
    if (sheetCanvas) {
      sheetCanvas.width = 0;
      sheetCanvas.height = 0;
    }
    bitmap.close();
  }
}

export async function generateSamplePortraitFile(): Promise<File> {
  const width = 1200;
  const height = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.moveTo(180, 1500);
  ctx.quadraticCurveTo(210, 1110, 445, 1020);
  ctx.lineTo(755, 1020);
  ctx.quadraticCurveTo(990, 1110, 1020, 1500);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F4F4F5';
  ctx.beginPath();
  ctx.moveTo(490, 1020);
  ctx.lineTo(600, 1260);
  ctx.lineTo(710, 1020);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#D4A383';
  ctx.fillRect(525, 845, 150, 210);

  ctx.fillStyle = '#C08E6E';
  ctx.beginPath();
  ctx.ellipse(600, 905, 76, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E2B495';
  ctx.beginPath();
  ctx.ellipse(395, 625, 34, 62, -0.1, 0, Math.PI * 2);
  ctx.ellipse(805, 625, 34, 62, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.ellipse(600, 470, 224, 248, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E8BE9E';
  ctx.beginPath();
  ctx.ellipse(600, 610, 198, 258, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.moveTo(395, 560);
  ctx.quadraticCurveTo(405, 310, 600, 290);
  ctx.quadraticCurveTo(795, 310, 805, 560);
  ctx.quadraticCurveTo(775, 430, 685, 415);
  ctx.quadraticCurveTo(585, 400, 475, 435);
  ctx.quadraticCurveTo(415, 455, 395, 560);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#3F3F46';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(465, 520);
  ctx.quadraticCurveTo(510, 504, 555, 518);
  ctx.moveTo(645, 518);
  ctx.quadraticCurveTo(690, 504, 735, 520);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(512, 570, 32, 17, 0, 0, Math.PI * 2);
  ctx.ellipse(688, 570, 32, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.arc(512, 570, 14, 0, Math.PI * 2);
  ctx.arc(688, 570, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#09090B';
  ctx.beginPath();
  ctx.arc(512, 570, 6, 0, Math.PI * 2);
  ctx.arc(688, 570, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#C08E6E';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(600, 575);
  ctx.lineTo(592, 675);
  ctx.quadraticCurveTo(600, 686, 616, 675);
  ctx.stroke();

  ctx.strokeStyle = '#A1625A';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(542, 745);
  ctx.quadraticCurveTo(600, 766, 658, 745);
  ctx.stroke();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) {
    throw new Error('Failed to generate sample portrait.');
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new File([new Uint8Array(bytes)], 'sample-id-portrait.png', {
    type: 'image/png',
    lastModified: Date.now(),
  });
}
