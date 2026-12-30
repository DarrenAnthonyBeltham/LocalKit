import type { Page, Worker as TesseractWorker } from 'tesseract.js';

export interface OcrLanguageOption {
  code: string;
  label: string;
}

export const OCR_LANGUAGES: readonly OcrLanguageOption[] = [
  { code: 'eng+deu+fra+spa', label: 'Auto (EN / ID / EU / JP / CN)' },
  { code: 'eng', label: 'English (Fast)' },
  { code: 'ind', label: 'Indonesian' },
  { code: 'deu', label: 'German' },
  { code: 'fra', label: 'French' },
  { code: 'spa', label: 'Spanish' },
  { code: 'ita', label: 'Italian' },
  { code: 'por', label: 'Portuguese' },
  { code: 'nld', label: 'Dutch' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'kor', label: 'Korean' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
  { code: 'chi_tra', label: 'Chinese (Traditional)' },
  { code: 'tha', label: 'Thai' },
  { code: 'vie', label: 'Vietnamese' },
  { code: 'ara', label: 'Arabic' },
  { code: 'rus', label: 'Russian' },
  { code: 'pol', label: 'Polish' },
  { code: 'tur', label: 'Turkish' },
];

const OCR_LANG_STORAGE_KEY = 'localkit-ocr-lang';
const DEFAULT_OCR_LANG = 'eng+deu+fra+spa';

export function getOcrLanguage(): string {
  if (typeof window === 'undefined') return DEFAULT_OCR_LANG;
  try {
    const saved = window.localStorage.getItem(OCR_LANG_STORAGE_KEY);
    if (saved && OCR_LANGUAGES.some((item) => item.code === saved)) {
      return saved;
    }
  } catch {}
  return DEFAULT_OCR_LANG;
}

export function setOcrLanguage(code: string): void {
  const valid = OCR_LANGUAGES.some((item) => item.code === code) ? code : DEFAULT_OCR_LANG;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OCR_LANG_STORAGE_KEY, valid);
    } catch {}
    window.dispatchEvent(new CustomEvent('ocr-language-changed', { detail: valid }));
  }
}

export interface OcrTextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  midY: number;
}

export type OcrEngineKind = 'paddle-webgpu' | 'paddle-wasm' | 'tesseract';

export interface SmartOcrResult {
  text: string;
  confidence: number;
  usedPass:
    | 'paddle-rgb'
    | 'paddle-enhanced'
    | 'enhanced-col'
    | 'enhanced-block'
    | 'enhanced-auto'
    | 'sauvola';
  deskewDeg: number;
  engine?: OcrEngineKind;
}

export interface PreparedOcrCanvases {
  previewUrl: string;
  ocrPreviewUrl: string;
  colorCanvas: HTMLCanvasElement;
  flatCanvas: HTMLCanvasElement;
  sauvolaCanvas: HTMLCanvasElement;
  deskewDeg: number;
  bounds: { x: number; y: number; w: number; h: number };
}

type OcrProgressCallback = (percent: number, stage: string) => void;
type PaddleWorkerMode = 'receipt' | 'document' | 'form';

interface PaddleWorkerOutcome {
  text: string;
  boxes: OcrTextBox[];
  confidence: number;
  engine: 'paddle-webgpu' | 'paddle-wasm';
  lineCount: number;
}

interface PendingPaddleJob {
  resolve: (value: PaddleWorkerOutcome) => void;
  reject: (reason: Error) => void;
  onProgress?: OcrProgressCallback;
}

let cachedWorkerPromise: Promise<TesseractWorker> | null = null;
let cachedWorkerLang: string | null = null;
let activeProgressListener: OcrProgressCallback | null = null;
let paddleWorker: Worker | null = null;
let paddleJobCounter = 0;
const pendingPaddleJobs = new Map<number, PendingPaddleJob>();
let ocrQueueTail: Promise<unknown> = Promise.resolve();
let idleWorkerTimerId: number | null = null;
let pageHideListenerRegistered = false;

const OCR_WORKER_IDLE_MS = 2 * 60 * 1000;

export function releaseCanvases(...canvases: Array<HTMLCanvasElement | null | undefined>): void {
  for (const canvas of canvases) {
    if (!canvas) continue;
    canvas.width = 0;
    canvas.height = 0;
  }
}

function revokeObjectUrls(...urls: Array<string | null | undefined>): void {
  for (const url of urls) {
    if (!url) continue;
    URL.revokeObjectURL(url);
  }
}

function computeLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function clearIdleWorkerTimer(): void {
  if (idleWorkerTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(idleWorkerTimerId);
    idleWorkerTimerId = null;
  }
}

function scheduleIdleWorkerRelease(): void {
  clearIdleWorkerTimer();
  if (typeof window === 'undefined') return;
  idleWorkerTimerId = window.setTimeout(() => {
    idleWorkerTimerId = null;
    void releaseOcrWorker();
  }, OCR_WORKER_IDLE_MS);
}

function registerPageHideCleanup(): void {
  if (pageHideListenerRegistered || typeof window === 'undefined') return;
  pageHideListenerRegistered = true;
  window.addEventListener('pagehide', () => {
    void releaseOcrWorker();
  });
}

function enqueueOcrTask<T>(task: () => Promise<T>): Promise<T> {
  const run = ocrQueueTail.then(task, task);
  ocrQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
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

export function detectDocumentBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number } {
  let borderLumSum = 0;
  let borderCount = 0;
  const edgeX = Math.max(4, Math.floor(width * 0.04));
  const edgeY = Math.max(4, Math.floor(height * 0.04));

  for (let y = 0; y < height; y += 2) {
    const rowOff = y * width;
    for (let x = 0; x < edgeX; x += 2) {
      const idxL = (rowOff + x) * 4;
      const idxR = (rowOff + (width - 1 - x)) * 4;
      borderLumSum += computeLuminance(data[idxL], data[idxL + 1], data[idxL + 2]);
      borderLumSum += computeLuminance(data[idxR], data[idxR + 1], data[idxR + 2]);
      borderCount += 2;
    }
  }
  for (let x = 0; x < width; x += 2) {
    for (let y = 0; y < edgeY; y += 2) {
      const idxT = (y * width + x) * 4;
      const idxB = ((height - 1 - y) * width + x) * 4;
      borderLumSum += computeLuminance(data[idxT], data[idxT + 1], data[idxT + 2]);
      borderLumSum += computeLuminance(data[idxB], data[idxB + 1], data[idxB + 2]);
      borderCount += 2;
    }
  }

  const borderAvgLum = borderCount > 0 ? borderLumSum / borderCount : 128;
  if (borderAvgLum >= 175) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const lumCutoff = Math.max(122, Math.min(165, borderAvgLum + 46));
  const blueCutoff = Math.max(85, Math.min(120, lumCutoff - 30));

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
      const lum = computeLuminance(r, g, b);

      if (lum >= lumCutoff && b >= blueCutoff) {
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

  const [x1, x2] = findLongestSpan(colRatio, 0.4);
  const [y1, y2] = findLongestSpan(rowRatio, 0.2);

  if (x2 <= x1 || y2 <= y1) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const cropW = x2 - x1 + 1;
  const cropH = y2 - y1 + 1;
  if (cropW < width * 0.16 || cropH < height * 0.2) {
    return { x: 0, y: 0, w: width, h: height };
  }

  const padX = Math.min(28, Math.round(cropW * 0.025));
  const padY = Math.min(48, Math.round(cropH * 0.045));
  const fx = Math.max(0, x1 - padX);
  const fy = Math.max(0, y1 - padY);
  const fw = Math.min(width - fx, cropW + padX * 2);
  const fh = Math.min(height - fy, cropH + padY * 2);
  return { x: fx, y: fy, w: Math.max(20, fw), h: Math.max(20, fh) };
}

function buildGrayscale(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    gray[i] = Math.round(computeLuminance(data[idx], data[idx + 1], data[idx + 2]));
  }
  return gray;
}

export function applyUnsharpMask(
  gray: Uint8Array,
  width: number,
  height: number,
  amount = 0.35
): Uint8Array {
  const out = new Uint8Array(gray.length);
  out.set(gray);

  for (let y = 1; y < height - 1; y += 1) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const i = rowOff + x;
      const blur =
        (gray[i - width - 1] +
          gray[i - width] * 2 +
          gray[i - width + 1] +
          gray[i - 1] * 2 +
          gray[i] * 4 +
          gray[i + 1] * 2 +
          gray[i + width - 1] +
          gray[i + width] * 2 +
          gray[i + width + 1]) /
        16;
      const sharpened = gray[i] + amount * (gray[i] - blur);
      out[i] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : Math.round(sharpened);
    }
  }
  return out;
}

export function estimateSkewAngleDeg(
  data: Uint8ClampedArray,
  width: number,
  height: number
): number {
  const sampleStep = Math.max(1, Math.floor(Math.max(width, height) / 320));
  const sw = Math.max(20, Math.floor(width / sampleStep));
  const sh = Math.max(20, Math.floor(height / sampleStep));
  const ink = new Uint8Array(sw * sh);

  let lumSum = 0;
  for (let sy = 0; sy < sh; sy += 1) {
    const oy = Math.min(height - 1, sy * sampleStep);
    for (let sx = 0; sx < sw; sx += 1) {
      const ox = Math.min(width - 1, sx * sampleStep);
      const idx = (oy * width + ox) * 4;
      lumSum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }
  }
  const thresh = (lumSum / (sw * sh)) * 0.8;

  let inkCount = 0;
  for (let sy = 0; sy < sh; sy += 1) {
    const oy = Math.min(height - 1, sy * sampleStep);
    for (let sx = 0; sx < sw; sx += 1) {
      const ox = Math.min(width - 1, sx * sampleStep);
      const idx = (oy * width + ox) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < thresh) {
        ink[sy * sw + sx] = 1;
        inkCount += 1;
      }
    }
  }

  if (inkCount < sw * sh * 0.015) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  const bins = new Int32Array(sh * 2);
  const cx = sw / 2;
  const cy = sh / 2;

  for (let angle = -10; angle <= 10; angle += 0.5) {
    const rad = (angle * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    bins.fill(0);

    for (let y = 0; y < sh; y += 1) {
      const rowOff = y * sw;
      const dy = y - cy;
      for (let x = 0; x < sw; x += 1) {
        if (ink[rowOff + x] === 0) continue;
        const ry = Math.round((x - cx) * sinA + dy * cosA + sh);
        if (ry >= 0 && ry < bins.length) {
          bins[ry] += 1;
        }
      }
    }

    let variance = 0;
    for (let i = 1; i < bins.length; i += 1) {
      const diff = bins[i] - bins[i - 1];
      variance += diff * diff;
    }

    if (variance > bestScore) {
      bestScore = variance;
      bestAngle = angle;
    }
  }

  return Math.abs(bestAngle) < 0.5 ? 0 : bestAngle;
}

export function isPageMostlyUniformWhite(
  data: Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 160));
  let whiteCount = 0;
  let totalCount = 0;
  for (let y = 0; y < height; y += step) {
    const rowOff = y * width;
    for (let x = 0; x < width; x += step) {
      const idx = (rowOff + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum >= 240) whiteCount += 1;
      totalCount += 1;
    }
  }
  return totalCount > 0 && whiteCount / totalCount >= 0.72;
}

export interface AdaptiveEnhanceOptions {
  radius?: number;
  whiteClip?: number;
  blackFloor?: number;
  gamma?: number;
  strokeHeal?: number;
}

export function applyAdaptiveEnhance(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: AdaptiveEnhanceOptions = {}
): void {
  const radius =
    options.radius ?? Math.max(14, Math.min(34, Math.round(width * 0.018)));
  const whiteClip = options.whiteClip ?? 0.96;
  const blackFloor = options.blackFloor ?? 0.56;
  const gamma = options.gamma ?? 2.0;
  const strokeHeal = options.strokeHeal ?? 0.35;
  const invRange = 1 / Math.max(0.05, whiteClip - blackFloor);

  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    const rowOff = y * width;
    const intRowOff = (y + 1) * stride;
    const intPrevOff = y * stride;
    for (let x = 0; x < width; x += 1) {
      rowSum += gray[rowOff + x];
      integral[intRowOff + x + 1] = integral[intPrevOff + x + 1] + rowSum;
    }
  }

  const normalized = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    const rowOff = y * width;
    const iY1 = y1 * stride;
    const iY2 = (y2 + 1) * stride;

    for (let x = 0; x < width; x += 1) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const area = Math.max(1, (x2 - x1 + 1) * (y2 - y1 + 1));
      const sum =
        integral[iY2 + x2 + 1] -
        integral[iY1 + x2 + 1] -
        integral[iY2 + x1] +
        integral[iY1 + x1];
      const localMean = Math.max(30, sum / area);
      const ratio = Math.min(1, gray[rowOff + x] / localMean);

      if (ratio >= whiteClip) {
        normalized[rowOff + x] = 255;
      } else if (ratio <= blackFloor) {
        normalized[rowOff + x] = 0;
      } else {
        const scaled = (ratio - blackFloor) * invRange;
        normalized[rowOff + x] = Math.round(Math.pow(scaled, gamma) * 255);
      }
    }
  }

  let output = normalized;
  if (strokeHeal > 0) {
    output = new Uint8Array(normalized);
    const keepWeight = 1 - strokeHeal;
    for (let y = 1; y < height - 1; y += 1) {
      const rowOff = y * width;
      for (let x = 1; x < width - 1; x += 1) {
        const i = rowOff + x;
        const center = normalized[i];
        const minNeighbor = Math.min(
          normalized[i - 1],
          normalized[i + 1],
          normalized[i - width],
          normalized[i + width]
        );
        if (minNeighbor < center) {
          output[i] = Math.round(center * keepWeight + minNeighbor * strokeHeal);
        }
      }
    }
  }

  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    const val = output[i];
    data[idx] = val;
    data[idx + 1] = val;
    data[idx + 2] = val;
    data[idx + 3] = 255;
  }
}

export function applyFlatFieldNormalization(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  _sharpenStrength = 0
): void {
  applyAdaptiveEnhance(data, width, height, {
    strokeHeal: 0.25,
    whiteClip: 0.96,
    blackFloor: 0.54,
    gamma: 1.9,
  });
}

export function applySauvolaBinarization(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  k = 0.14,
  windowRatio = 0.024
): void {
  const gray = buildGrayscale(data, width, height);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  const integralSq = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    let rowSqSum = 0;
    const rowOff = y * width;
    const intRowOff = (y + 1) * stride;
    const intPrevOff = y * stride;
    for (let x = 0; x < width; x += 1) {
      const g = gray[rowOff + x];
      rowSum += g;
      rowSqSum += g * g;
      integral[intRowOff + x + 1] = integral[intPrevOff + x + 1] + rowSum;
      integralSq[intRowOff + x + 1] = integralSq[intPrevOff + x + 1] + rowSqSum;
    }
  }

  const radius = Math.max(12, Math.min(36, Math.round(width * windowRatio)));

  for (let y = 0; y < height; y += 1) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    const rowOff = y * width;
    const iY1 = y1 * stride;
    const iY2 = (y2 + 1) * stride;

    for (let x = 0; x < width; x += 1) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const area = Math.max(1, (x2 - x1 + 1) * (y2 - y1 + 1));
      const sum =
        integral[iY2 + x2 + 1] -
        integral[iY1 + x2 + 1] -
        integral[iY2 + x1] +
        integral[iY1 + x1];
      const sumSq =
        integralSq[iY2 + x2 + 1] -
        integralSq[iY1 + x2 + 1] -
        integralSq[iY2 + x1] +
        integralSq[iY1 + x1];

      const mean = sum / area;
      const variance = Math.max(0, sumSq / area - mean * mean);
      const stdDev = Math.sqrt(variance);
      const threshold = mean * (1 + k * (stdDev / 128 - 1));
      const outVal = gray[rowOff + x] < threshold ? 0 : 255;

      const idx = (rowOff + x) * 4;
      data[idx] = outVal;
      data[idx + 1] = outVal;
      data[idx + 2] = outVal;
      data[idx + 3] = 255;
    }
  }
}

export function reconstructRowsFromPage(page: Page): string {
  const words: Array<{ text: string; x0: number; x1: number; yMid: number; h: number }> = [];
  if (page.blocks) {
    for (const block of page.blocks) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          for (const word of line.words) {
            const txt = (word.text || '').trim();
            if (!txt) continue;
            const { x0, y0, x1, y1 } = word.bbox;
            words.push({
              text: txt,
              x0,
              x1,
              yMid: (y0 + y1) / 2,
              h: Math.max(6, y1 - y0),
            });
          }
        }
      }
    }
  }

  if (words.length < 3) {
    return page.text || '';
  }

  const heights = words.map((w) => w.h).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 18;
  const maxRowGap = Math.max(8, Math.min(28, medianH * 0.62));

  words.sort((a, b) => a.yMid - b.yMid || a.x0 - b.x0);
  const rows: Array<Array<(typeof words)[number]>> = [];

  for (const word of words) {
    let placed = false;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 3); i -= 1) {
      const row = rows[i];
      const refY = row.reduce((sum, w) => sum + w.yMid, 0) / row.length;
      const refH = row.reduce((sum, w) => sum + w.h, 0) / row.length;
      const tolerance = Math.min(maxRowGap, Math.max(7, Math.min(24, refH * 0.56)));
      if (Math.abs(word.yMid - refY) <= tolerance) {
        row.push(word);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push([word]);
    }
  }

  return rows
    .map((row) => {
      const sorted = row.sort((a, b) => a.x0 - b.x0);
      let line = sorted[0].text;
      for (let i = 1; i < sorted.length; i += 1) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const avgH = Math.max(8, (prev.h + curr.h) / 2);
        const gap = curr.x0 - prev.x1;
        line += gap > avgH * 2.5 ? '   ' : ' ';
        line += curr.text;
      }
      return line;
    })
    .join('\n');
}

export async function prepareOcrCanvases(
  file: File,
  options: { rotationDeg?: 0 | 90 | 180 | 270; autoCrop?: boolean; autoDeskew?: boolean } = {}
): Promise<PreparedOcrCanvases> {
  if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.name)) {
    throw new Error('Please drop or select a valid image file (JPG, PNG, or WebP).');
  }

  const rotationDeg = options.rotationDeg ?? 0;
  const autoCrop = options.autoCrop ?? true;
  const autoDeskew = options.autoDeskew ?? true;

  const bitmap = await createImageBitmap(file);
  try {
    const swapAxes = rotationDeg === 90 || rotationDeg === 270;
    const natRotW = swapAxes ? bitmap.height : bitmap.width;
    const natRotH = swapAxes ? bitmap.width : bitmap.height;

    const proxyScale = Math.min(1, 1200 / Math.max(natRotW, natRotH, 1));
    const proxyW = Math.max(1, Math.round(natRotW * proxyScale));
    const proxyH = Math.max(1, Math.round(natRotH * proxyScale));

    const proxyCanvas = document.createElement('canvas');
    proxyCanvas.width = proxyW;
    proxyCanvas.height = proxyH;
    const pxCtx = proxyCanvas.getContext('2d', { willReadFrequently: true });
    if (!pxCtx) throw new Error('Canvas unavailable.');

    pxCtx.fillStyle = '#FFFFFF';
    pxCtx.fillRect(0, 0, proxyW, proxyH);
    pxCtx.save();
    pxCtx.translate(proxyW / 2, proxyH / 2);
    pxCtx.rotate((rotationDeg * Math.PI) / 180);
    const drawProxyW = swapAxes ? proxyH : proxyW;
    const drawProxyH = swapAxes ? proxyW : proxyH;
    pxCtx.drawImage(bitmap, -drawProxyW / 2, -drawProxyH / 2, drawProxyW, drawProxyH);
    pxCtx.restore();

    const proxyBounds = autoCrop
      ? detectDocumentBounds(pxCtx.getImageData(0, 0, proxyW, proxyH).data, proxyW, proxyH)
      : { x: 0, y: 0, w: proxyW, h: proxyH };
    proxyCanvas.width = 0;
    proxyCanvas.height = 0;

    const invProxy = 1 / proxyScale;
    const bounds = {
      x: Math.max(0, Math.round(proxyBounds.x * invProxy)),
      y: Math.max(0, Math.round(proxyBounds.y * invProxy)),
      w: Math.max(1, Math.min(natRotW, Math.round(proxyBounds.w * invProxy))),
      h: Math.max(1, Math.min(natRotH, Math.round(proxyBounds.h * invProxy))),
    };

    const fullRotCanvas = document.createElement('canvas');
    const maxFullEdge = 2800;
    const fullScale = Math.min(1, maxFullEdge / Math.max(natRotW, natRotH, 1));
    const fullRotW = Math.max(1, Math.round(natRotW * fullScale));
    const fullRotH = Math.max(1, Math.round(natRotH * fullScale));
    fullRotCanvas.width = fullRotW;
    fullRotCanvas.height = fullRotH;
    const frCtx = fullRotCanvas.getContext('2d');
    if (!frCtx) throw new Error('Full rotation canvas unavailable.');
    frCtx.imageSmoothingEnabled = true;
    frCtx.imageSmoothingQuality = 'high';
    frCtx.fillStyle = '#FFFFFF';
    frCtx.fillRect(0, 0, fullRotW, fullRotH);
    frCtx.save();
    frCtx.translate(fullRotW / 2, fullRotH / 2);
    frCtx.rotate((rotationDeg * Math.PI) / 180);
    const drawFullW = swapAxes ? fullRotH : fullRotW;
    const drawFullH = swapAxes ? fullRotW : fullRotH;
    frCtx.drawImage(bitmap, -drawFullW / 2, -drawFullH / 2, drawFullW, drawFullH);
    frCtx.restore();

    const cropX = Math.max(0, Math.round(bounds.x * fullScale));
    const cropY = Math.max(0, Math.round(bounds.y * fullScale));
    const cropW = Math.max(1, Math.min(fullRotW - cropX, Math.round(bounds.w * fullScale)));
    const cropH = Math.max(1, Math.min(fullRotH - cropY, Math.round(bounds.h * fullScale)));

    const isNarrowReceipt = cropH / Math.max(1, cropW) >= 1.65;
    const targetOcrW = isNarrowReceipt
      ? Math.max(820, Math.min(1150, Math.round(cropW * 2.5)))
      : Math.max(1100, Math.min(1650, Math.round(cropW * 1.4)));
    const targetOcrH = Math.max(1, Math.round((cropH * targetOcrW) / Math.max(1, cropW)));

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = targetOcrW;
    baseCanvas.height = targetOcrH;
    const bCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
    if (!bCtx) {
      fullRotCanvas.width = 0;
      fullRotCanvas.height = 0;
      throw new Error('OCR base canvas unavailable.');
    }
    bCtx.imageSmoothingEnabled = true;
    bCtx.imageSmoothingQuality = 'high';
    bCtx.fillStyle = '#FFFFFF';
    bCtx.fillRect(0, 0, targetOcrW, targetOcrH);
    bCtx.drawImage(fullRotCanvas, cropX, cropY, cropW, cropH, 0, 0, targetOcrW, targetOcrH);
    fullRotCanvas.width = 0;
    fullRotCanvas.height = 0;

    let deskewDeg = 0;
    if (autoDeskew) {
      const baseData = bCtx.getImageData(0, 0, targetOcrW, targetOcrH);
      deskewDeg = estimateSkewAngleDeg(baseData.data, targetOcrW, targetOcrH);
    }

    const alignedCanvas = document.createElement('canvas');
    alignedCanvas.width = targetOcrW;
    alignedCanvas.height = targetOcrH;
    const aCtx = alignedCanvas.getContext('2d', { willReadFrequently: true });
    if (!aCtx) {
      baseCanvas.width = 0;
      baseCanvas.height = 0;
      throw new Error('Aligned canvas unavailable.');
    }
    aCtx.fillStyle = '#FFFFFF';
    aCtx.fillRect(0, 0, targetOcrW, targetOcrH);
    if (deskewDeg !== 0) {
      aCtx.save();
      aCtx.translate(targetOcrW / 2, targetOcrH / 2);
      aCtx.rotate((deskewDeg * Math.PI) / 180);
      aCtx.drawImage(baseCanvas, -targetOcrW / 2, -targetOcrH / 2);
      aCtx.restore();
    } else {
      aCtx.drawImage(baseCanvas, 0, 0);
    }
    baseCanvas.width = 0;
    baseCanvas.height = 0;

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = Math.min(1100, targetOcrW);
    previewCanvas.height = Math.max(
      1,
      Math.round((targetOcrH * previewCanvas.width) / Math.max(1, targetOcrW))
    );
    const pCtx = previewCanvas.getContext('2d');
    if (!pCtx) {
      alignedCanvas.width = 0;
      alignedCanvas.height = 0;
      throw new Error('Preview canvas unavailable.');
    }
    pCtx.drawImage(alignedCanvas, 0, 0, previewCanvas.width, previewCanvas.height);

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

    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = targetOcrW;
    colorCanvas.height = targetOcrH;
    const cCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
    if (!cCtx) {
      URL.revokeObjectURL(previewUrl);
      alignedCanvas.width = 0;
      alignedCanvas.height = 0;
      throw new Error('Color OCR canvas unavailable.');
    }
    cCtx.drawImage(alignedCanvas, 0, 0);

    const flatCanvas = document.createElement('canvas');
    flatCanvas.width = targetOcrW;
    flatCanvas.height = targetOcrH;
    const fCtx = flatCanvas.getContext('2d', { willReadFrequently: true });
    if (!fCtx) {
      revokeObjectUrls(previewUrl);
      releaseCanvases(alignedCanvas, colorCanvas);
      throw new Error('Enhanced OCR canvas unavailable.');
    }
    fCtx.drawImage(alignedCanvas, 0, 0);
    const flatData = fCtx.getImageData(0, 0, targetOcrW, targetOcrH);
    const cleanDigitalWhite = isPageMostlyUniformWhite(flatData.data, targetOcrW, targetOcrH);
    if (!cleanDigitalWhite) {
      applyAdaptiveEnhance(flatData.data, targetOcrW, targetOcrH, {
        radius: isNarrowReceipt
          ? Math.max(12, Math.min(20, Math.round(targetOcrW * 0.018)))
          : Math.max(18, Math.min(34, Math.round(targetOcrW * 0.02))),
        whiteClip: 0.96,
        blackFloor: 0.55,
        gamma: 2.0,
        strokeHeal: isNarrowReceipt ? 0.35 : 0.15,
      });
      fCtx.putImageData(flatData, 0, 0);
    }

    const sauvolaCanvas = document.createElement('canvas');
    sauvolaCanvas.width = targetOcrW;
    sauvolaCanvas.height = targetOcrH;
    const sCtx = sauvolaCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) {
      URL.revokeObjectURL(previewUrl);
      alignedCanvas.width = 0;
      alignedCanvas.height = 0;
      colorCanvas.width = 0;
      colorCanvas.height = 0;
      flatCanvas.width = 0;
      flatCanvas.height = 0;
      throw new Error('Sauvola OCR canvas unavailable.');
    }
    sCtx.drawImage(alignedCanvas, 0, 0);
    const sauvolaData = sCtx.getImageData(0, 0, targetOcrW, targetOcrH);
    applySauvolaBinarization(sauvolaData.data, targetOcrW, targetOcrH, 0.14, 0.024);
    sCtx.putImageData(sauvolaData, 0, 0);

    alignedCanvas.width = 0;
    alignedCanvas.height = 0;

    let ocrPreviewBlob: Blob;
    try {
      ocrPreviewBlob = await new Promise<Blob>((resolve, reject) => {
        flatCanvas.toBlob(
          (res) => (res ? resolve(res) : reject(new Error('Failed to render OCR preview.'))),
          'image/png'
        );
      });
    } catch (error) {
      URL.revokeObjectURL(previewUrl);
      colorCanvas.width = 0;
      colorCanvas.height = 0;
      flatCanvas.width = 0;
      flatCanvas.height = 0;
      sauvolaCanvas.width = 0;
      sauvolaCanvas.height = 0;
      throw error;
    }
    const ocrPreviewUrl = URL.createObjectURL(ocrPreviewBlob);

    return {
      previewUrl,
      ocrPreviewUrl,
      colorCanvas,
      flatCanvas,
      sauvolaCanvas,
      deskewDeg,
      bounds,
    };
  } finally {
    bitmap.close();
  }
}

function getPaddleOcrWorker(): Worker {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    throw new Error('Web Workers are unavailable in this environment.');
  }
  if (!paddleWorker) {
    paddleWorker = new Worker(new URL('./paddle-ocr.worker.ts', import.meta.url), {
      type: 'module',
    });
    paddleWorker.onmessage = (event: MessageEvent) => {
      const msg = event.data as {
        type: 'progress' | 'result' | 'error' | 'released';
        id: number;
        percent?: number;
        stage?: string;
        text?: string;
        boxes?: OcrTextBox[];
        confidence?: number;
        engine?: 'paddle-webgpu' | 'paddle-wasm';
        lineCount?: number;
        error?: string;
      };
      const job = pendingPaddleJobs.get(msg.id);
      if (!job) return;
      if (msg.type === 'progress') {
        job.onProgress?.(msg.percent ?? 0, msg.stage ?? 'Running OCR...');
        return;
      }
      pendingPaddleJobs.delete(msg.id);
      if (msg.type === 'result') {
        job.resolve({
          text: msg.text ?? '',
          boxes: msg.boxes ?? [],
          confidence: msg.confidence ?? 0,
          engine: msg.engine ?? 'paddle-wasm',
          lineCount: msg.lineCount ?? 0,
        });
      } else {
        job.reject(new Error(msg.error || 'PaddleOCR worker failed.'));
      }
    };
    paddleWorker.onerror = (event) => {
      const error = new Error(event.message || 'PaddleOCR worker crashed.');
      for (const [jobId, job] of pendingPaddleJobs.entries()) {
        pendingPaddleJobs.delete(jobId);
        job.reject(error);
      }
      if (paddleWorker) {
        paddleWorker.terminate();
        paddleWorker = null;
      }
    };
    paddleWorker.onmessageerror = () => {
      const error = new Error('PaddleOCR worker message deserialization failed.');
      for (const [jobId, job] of pendingPaddleJobs.entries()) {
        pendingPaddleJobs.delete(jobId);
        job.reject(error);
      }
      if (paddleWorker) {
        paddleWorker.terminate();
        paddleWorker = null;
      }
    };
  }
  return paddleWorker;
}

async function runPaddleCanvasRecognize(
  canvas: HTMLCanvasElement,
  mode: PaddleWorkerMode,
  onProgress?: OcrProgressCallback
): Promise<PaddleWorkerOutcome> {
  clearIdleWorkerTimer();
  registerPageHideCleanup();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas context unavailable for OCR.');
  }
  const width = Math.max(1, canvas.width);
  const height = Math.max(1, canvas.height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const rgbaCopy = new Uint8ClampedArray(imageData.data.length);
  rgbaCopy.set(imageData.data);
  const worker = getPaddleOcrWorker();
  const id = ++paddleJobCounter;
  const modelBaseUrl = (import.meta.env.PUBLIC_OCR_MODEL_BASE_URL ?? '').trim();
  const wasmBaseUrl = (import.meta.env.PUBLIC_ORT_WASM_BASE_URL ?? '').trim();

  return new Promise<PaddleWorkerOutcome>((resolve, reject) => {
    pendingPaddleJobs.set(id, { resolve, reject, onProgress });
    worker.postMessage(
      {
        type: 'recognize',
        id,
        rgbaBuffer: rgbaCopy.buffer,
        width,
        height,
        lang: getOcrLanguage(),
        mode,
        modelBaseUrl,
        wasmBaseUrl,
      },
      [rgbaCopy.buffer]
    );
  });
}

async function getSharedOcrWorker(langOverride?: string): Promise<TesseractWorker> {
  clearIdleWorkerTimer();
  registerPageHideCleanup();
  const targetLang = langOverride || getOcrLanguage();
  if (cachedWorkerPromise && cachedWorkerLang !== targetLang) {
    await releaseTesseractWorker();
  }
  if (!cachedWorkerPromise) {
    cachedWorkerLang = targetLang;
    cachedWorkerPromise = import('tesseract.js')
      .then(({ createWorker }) =>
        createWorker(targetLang, 1, {
          logger: (msg) => {
            if (activeProgressListener) {
              const pct = Math.round((msg.progress || 0) * 100);
              activeProgressListener(pct, msg.status || 'Reading text...');
            }
          },
        })
      )
      .catch((error) => {
        cachedWorkerPromise = null;
        cachedWorkerLang = null;
        throw error;
      });
  }
  return cachedWorkerPromise;
}

async function releaseTesseractWorker(): Promise<void> {
  if (!cachedWorkerPromise) return;
  const workerPromise = cachedWorkerPromise;
  cachedWorkerPromise = null;
  cachedWorkerLang = null;
  try {
    const worker = await workerPromise;
    await worker.terminate();
  } catch {}
}

export async function releaseOcrWorker(): Promise<void> {
  clearIdleWorkerTimer();
  if (paddleWorker) {
    const worker = paddleWorker;
    paddleWorker = null;
    for (const [jobId, job] of pendingPaddleJobs.entries()) {
      pendingPaddleJobs.delete(jobId);
      job.reject(new Error('OCR worker released.'));
    }
    try {
      worker.postMessage({ type: 'release', id: 0 });
    } catch {}
    worker.terminate();
  }
  await releaseTesseractWorker();
}

function scoreOcrCandidate(text: string, confidence: number): number {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length >= 3);
  const wordCount = (text.match(/[\p{L}\p{N}]{2,}/gu) ?? []).length;
  const digitMatches = (text.match(/\d{2,}/g) ?? []).length;
  const totalKeyword =
    /(?:sub\s*total|grand\s*total|total|tax|service|amount|due|invoice|jumlah|bayar|gesamt|summe|montant|totale|合計|小計|합계|合计|总计|รวม|tổng|итого)/i.test(
      text
    )
      ? 14
      : 0;
  return (
    confidence * 1.45 +
    Math.min(34, lines.length * 1.5) +
    Math.min(28, wordCount * 0.45) +
    Math.min(24, digitMatches * 1.6) +
    totalKeyword
  );
}

async function runTesseractCanvasOcr(
  canvas: HTMLCanvasElement,
  onProgress?: OcrProgressCallback
): Promise<{ text: string; confidence: number }> {
  const { PSM } = await import('tesseract.js');
  const worker = await getSharedOcrWorker();
  activeProgressListener = onProgress
    ? (pct, stage) => onProgress(Math.round(pct * 0.55), `Fallback 1/2: ${stage}`)
    : null;
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const res1 = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const text1 = reconstructRowsFromPage(res1.data).trim() || res1.data.text || '';
    const conf1 = Math.round(res1.data.confidence || 0);
    const score1 = scoreOcrCandidate(text1, conf1);

    if (conf1 >= 80 && text1.length >= 60) {
      onProgress?.(100, 'OCR complete');
      return { text: text1, confidence: conf1 };
    }

    activeProgressListener = onProgress
      ? (pct, stage) => onProgress(55 + Math.round(pct * 0.45), `Fallback 2/2: ${stage}`)
      : null;

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const res2 = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const text2 = reconstructRowsFromPage(res2.data).trim() || res2.data.text || '';
    const conf2 = Math.round(res2.data.confidence || 0);
    const score2 = scoreOcrCandidate(text2, conf2);

    onProgress?.(100, 'OCR complete');
    if (score2 > score1) {
      return { text: text2, confidence: conf2 };
    }
    return { text: text1, confidence: conf1 };
  } finally {
    activeProgressListener = null;
    scheduleIdleWorkerRelease();
  }
}

export function runCanvasOcr(
  canvas: HTMLCanvasElement,
  onProgress?: OcrProgressCallback
): Promise<{ text: string; confidence: number }> {
  return enqueueOcrTask(async () => {
    try {
      let paddleError: unknown = null;
      try {
        const paddle = await runPaddleCanvasRecognize(canvas, 'document', onProgress);
        if (paddle.text.trim().length > 0 || paddle.confidence > 0) {
          return { text: paddle.text, confidence: paddle.confidence };
        }
      } catch (err) {
        paddleError = err;
      }
      try {
        return await runTesseractCanvasOcr(canvas, onProgress);
      } catch (tessError) {
        if (paddleError instanceof Error) {
          throw new Error(`PaddleOCR failed (${paddleError.message}); Tesseract fallback failed.`);
        }
        throw tessError;
      }
    } finally {
      scheduleIdleWorkerRelease();
    }
  });
}

async function runTesseractCanvasOcrTextBoxes(
  canvas: HTMLCanvasElement,
  onProgress?: OcrProgressCallback
): Promise<{ boxes: OcrTextBox[]; confidence: number }> {
  const { PSM } = await import('tesseract.js');
  const worker = await getSharedOcrWorker();
  activeProgressListener = onProgress ?? null;
  const imgW = Math.max(1, canvas.width);
  const imgH = Math.max(1, canvas.height);

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const res = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const boxes: OcrTextBox[] = [];

    if (res.data.blocks) {
      for (const block of res.data.blocks) {
        for (const paragraph of block.paragraphs) {
          for (const line of paragraph.lines) {
            const words = line.words
              .filter((w) => (w.text || '').trim().length > 0 && w.confidence >= 25)
              .sort((a, b) => a.bbox.x0 - b.bbox.x0);
            if (words.length === 0) continue;

            let phraseWords = [words[0]];
            const flushPhrase = () => {
              const text = phraseWords.map((w) => w.text.trim()).join(' ').trim();
              if (!text) return;
              const x0 = Math.min(...phraseWords.map((w) => w.bbox.x0));
              const y0 = Math.min(...phraseWords.map((w) => w.bbox.y0));
              const x1 = Math.max(...phraseWords.map((w) => w.bbox.x1));
              const y1 = Math.max(...phraseWords.map((w) => w.bbox.y1));
              const nx = Math.max(0, Math.min(1, x0 / imgW));
              const ny = Math.max(0, Math.min(1, y0 / imgH));
              const nw = Math.max(0.005, Math.min(1 - nx, (x1 - x0) / imgW));
              const nh = Math.max(0.008, Math.min(0.12, (y1 - y0) / imgH));
              boxes.push({
                text,
                x: nx,
                y: ny,
                w: nw,
                h: nh,
                midY: ny + nh / 2,
              });
            };

            for (let i = 1; i < words.length; i += 1) {
              const prev = words[i - 1];
              const curr = words[i];
              const avgH = Math.max(
                8,
                (prev.bbox.y1 - prev.bbox.y0 + (curr.bbox.y1 - curr.bbox.y0)) / 2
              );
              const gap = curr.bbox.x0 - prev.bbox.x1;
              if (gap > avgH * 1.8) {
                flushPhrase();
                phraseWords = [curr];
              } else {
                phraseWords.push(curr);
              }
            }
            flushPhrase();
          }
        }
      }
    }

    return {
      boxes,
      confidence: Math.round(res.data.confidence || 0),
    };
  } finally {
    activeProgressListener = null;
    scheduleIdleWorkerRelease();
  }
}

export function runCanvasOcrTextBoxes(
  canvas: HTMLCanvasElement,
  onProgress?: OcrProgressCallback
): Promise<{ boxes: OcrTextBox[]; confidence: number }> {
  return enqueueOcrTask(async () => {
    try {
      try {
        const paddle = await runPaddleCanvasRecognize(canvas, 'form', onProgress);
        if (paddle.boxes.length > 0) {
          return { boxes: paddle.boxes, confidence: paddle.confidence };
        }
      } catch {}
      return await runTesseractCanvasOcrTextBoxes(canvas, onProgress);
    } finally {
      scheduleIdleWorkerRelease();
    }
  });
}

async function runTesseractSmartDualPassOcr(
  flatCanvas: HTMLCanvasElement,
  sauvolaCanvas: HTMLCanvasElement,
  deskewDeg: number,
  onProgress?: OcrProgressCallback
): Promise<SmartOcrResult> {
  const { PSM } = await import('tesseract.js');
  const worker = await getSharedOcrWorker();
  const isNarrow = flatCanvas.height / Math.max(1, flatCanvas.width) >= 1.5;

  const candidates: SmartOcrResult[] = [];
  const scores: number[] = [];

  const runPass = async (
    canvas: HTMLCanvasElement,
    psm: (typeof PSM)[keyof typeof PSM],
    usedPass: SmartOcrResult['usedPass'],
    startPct: number,
    spanPct: number,
    label: string
  ) => {
    activeProgressListener = onProgress
      ? (pct, stage) => onProgress(startPct + Math.round((pct / 100) * spanPct), `${label}: ${stage}`)
      : null;
    await worker.setParameters({
      tessedit_pageseg_mode: psm,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const res = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const text = reconstructRowsFromPage(res.data).trim() || res.data.text || '';
    const confidence = Math.round(res.data.confidence || 0);
    candidates.push({ text, confidence, usedPass, deskewDeg, engine: 'tesseract' });
    scores.push(scoreOcrCandidate(text, confidence));
    const totalChars = text.trim().length;
    if (totalChars > 0) {
      return { text, confidence, usedPass, deskewDeg, engine: 'tesseract' };
    }
    return { text, confidence, usedPass, deskewDeg, engine: 'tesseract' };
  };

  try {
    const p1 = await runPass(
      flatCanvas,
      isNarrow ? PSM.SINGLE_COLUMN : PSM.AUTO,
      isNarrow ? 'enhanced-col' : 'enhanced-auto',
      0,
      40,
      'Fallback 1/3'
    );
    const p1Lines = p1.text.split(/\r?\n/).filter((l) => l.trim().length >= 3).length;
    if (p1.confidence >= 80 && p1Lines >= 5) {
      onProgress?.(100, 'OCR complete');
      return candidates[0];
    }

    const p2 = await runPass(
      flatCanvas,
      PSM.SINGLE_BLOCK,
      'enhanced-block',
      40,
      35,
      'Fallback 2/3'
    );
    if (p2.confidence >= 80) {
      onProgress?.(100, 'OCR complete');
      return scores[1] >= scores[0] ? candidates[1] : candidates[0];
    }

    const bestSoFarConf = Math.max(p1.confidence, p2.confidence);
    if (bestSoFarConf < 74) {
      await runPass(sauvolaCanvas, PSM.AUTO, 'sauvola', 75, 25, 'Fallback 3/3');
    }

    let bestIdx = 0;
    for (let i = 1; i < scores.length; i += 1) {
      if (scores[i] > scores[bestIdx]) {
        bestIdx = i;
      }
    }
    onProgress?.(100, 'OCR complete');
    return candidates[bestIdx];
  } finally {
    activeProgressListener = null;
    scheduleIdleWorkerRelease();
  }
}

export function runSmartDualPassOcr(
  flatCanvas: HTMLCanvasElement,
  sauvolaCanvas: HTMLCanvasElement,
  deskewDeg: number,
  onProgress?: OcrProgressCallback,
  colorCanvas?: HTMLCanvasElement,
  preferredMode: 'auto' | 'receipt' | 'document' = 'auto'
): Promise<SmartOcrResult> {
  return enqueueOcrTask(async () => {
    try {
      const primaryCanvas = colorCanvas ?? flatCanvas;
      const isNarrow = primaryCanvas.height / Math.max(1, primaryCanvas.width) >= 1.35;
      const mode: PaddleWorkerMode =
        preferredMode === 'auto' ? (isNarrow ? 'receipt' : 'document') : preferredMode;

      try {
        const p1 = await runPaddleCanvasRecognize(
          primaryCanvas,
          mode,
          onProgress
            ? (pct, stage) => onProgress(Math.round(pct * (colorCanvas ? 0.65 : 1)), stage)
            : undefined
        );
        const p1Lines = p1.text.split(/\r?\n/).filter((l) => l.trim().length >= 3).length;
        const p1Result: SmartOcrResult = {
          text: p1.text,
          confidence: p1.confidence,
          usedPass: colorCanvas ? 'paddle-rgb' : 'paddle-enhanced',
          deskewDeg,
          engine: p1.engine,
        };

        if (!colorCanvas || (p1.confidence >= 78 && p1Lines >= 4)) {
          onProgress?.(100, 'OCR complete');
          return p1Result;
        }

        const p2 = await runPaddleCanvasRecognize(
          flatCanvas,
          mode,
          onProgress
            ? (pct, stage) => onProgress(65 + Math.round(pct * 0.35), `Rescue pass: ${stage}`)
            : undefined
        );
        const p2Result: SmartOcrResult = {
          text: p2.text,
          confidence: p2.confidence,
          usedPass: 'paddle-enhanced',
          deskewDeg,
          engine: p2.engine,
        };

        const s1 = scoreOcrCandidate(p1Result.text, p1Result.confidence);
        const s2 = scoreOcrCandidate(p2Result.text, p2Result.confidence);
        onProgress?.(100, 'OCR complete');
        return s2 > s1 ? p2Result : p1Result;
      } catch {
        return await runTesseractSmartDualPassOcr(
          flatCanvas,
          sauvolaCanvas,
          deskewDeg,
          onProgress
        );
      }
    } finally {
      scheduleIdleWorkerRelease();
    }
  });
}

export interface UniversalDocumentOcrResult {
  text: string;
  confidence: number;
  source: 'pdf-text' | 'pdf-ocr' | 'pdf-hybrid' | 'image-ocr';
  usedPass: string;
  pageCount: number;
  ocrPagesCount: number;
}

function reconstructPdfPageRows(
  items: readonly unknown[],
  viewport: { convertToViewportPoint: (x: number, y: number) => number[] }
): string {
  const words: Array<{ text: string; x0: number; x1: number; yMid: number; h: number }> = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || !('str' in raw)) continue;
    const item = raw as { str?: unknown; transform?: unknown; width?: unknown; height?: unknown };
    if (typeof item.str !== 'string') continue;
    const text = item.str.trim();
    if (!text) continue;
    const tx = Array.isArray(item.transform) ? item.transform : [];
    if (tx.length < 6) continue;
    const x = Number(tx[4]) || 0;
    const y = Number(tx[5]) || 0;
    const pt = viewport.convertToViewportPoint(x, y);
    const vx = Number(pt[0]) || 0;
    const vy = Number(pt[1]) || 0;
    const fontH = Math.max(
      6,
      typeof item.height === 'number' && item.height > 0
        ? item.height
        : Math.max(Math.abs(Number(tx[0]) || 0), Math.abs(Number(tx[3]) || 0), 10)
    );
    const w = Math.max(4, typeof item.width === 'number' && item.width > 0 ? item.width : text.length * fontH * 0.5);
    words.push({
      text,
      x0: vx,
      x1: vx + w,
      yMid: vy - fontH * 0.35,
      h: fontH,
    });
  }

  if (words.length === 0) return '';

  words.sort((a, b) => a.yMid - b.yMid || a.x0 - b.x0);
  const rows: Array<Array<(typeof words)[number]>> = [];

  for (const word of words) {
    let placed = false;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 4); i -= 1) {
      const row = rows[i];
      const refY = row.reduce((s, w) => s + w.yMid, 0) / row.length;
      const refH = row.reduce((s, w) => s + w.h, 0) / row.length;
      const tol = Math.max(4, Math.min(18, Math.max(refH, word.h) * 0.55));
      if (Math.abs(word.yMid - refY) <= tol) {
        row.push(word);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push([word]);
    }
  }

  return rows
    .map((row) => {
      const sorted = row.sort((a, b) => a.x0 - b.x0);
      let line = sorted[0].text;
      for (let i = 1; i < sorted.length; i += 1) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const avgH = Math.max(6, (prev.h + curr.h) / 2);
        const gap = curr.x0 - prev.x1;
        line += gap > avgH * 2.2 ? '   ' : gap > avgH * 0.12 ? ' ' : '';
        line += curr.text;
      }
      return line.trim();
    })
    .filter(Boolean)
    .join('\n');
}

export async function extractDocumentTextFromFile(
  file: File,
  options: {
    preferredMode?: 'auto' | 'receipt' | 'document';
    maxPdfPages?: number;
    onProgress?: OcrProgressCallback;
  } = {}
): Promise<UniversalDocumentOcrResult> {
  const isPdf =
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  if (!isPdf) {
    let colorCanvas: HTMLCanvasElement | null = null;
    let flatCanvas: HTMLCanvasElement | null = null;
    let sauvolaCanvas: HTMLCanvasElement | null = null;
    let previewUrl = '';
    let ocrPreviewUrl = '';
    try {
      const prepared = await prepareOcrCanvases(file, {
        autoCrop: true,
        autoDeskew: true,
      });
      colorCanvas = prepared.colorCanvas;
      flatCanvas = prepared.flatCanvas;
      sauvolaCanvas = prepared.sauvolaCanvas;
      previewUrl = prepared.previewUrl;
      ocrPreviewUrl = prepared.ocrPreviewUrl;

      const ocrResult = await runSmartDualPassOcr(
        prepared.flatCanvas,
        prepared.sauvolaCanvas,
        prepared.deskewDeg,
        options.onProgress,
        prepared.colorCanvas,
        options.preferredMode ?? 'auto'
      );

      return {
        text: ocrResult.text,
        confidence: ocrResult.confidence,
        source: 'image-ocr',
        usedPass: ocrResult.usedPass,
        pageCount: 1,
        ocrPagesCount: 1,
      };
    } finally {
      if (colorCanvas) {
        colorCanvas.width = 0;
        colorCanvas.height = 0;
      }
      if (flatCanvas) {
        flatCanvas.width = 0;
        flatCanvas.height = 0;
      }
      if (sauvolaCanvas) {
        sauvolaCanvas.width = 0;
        sauvolaCanvas.height = 0;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    }
  }

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new Error('The selected PDF file is empty.');
  }

  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await loadingTask.promise;
    const totalPages = Math.min(doc.numPages, options.maxPdfPages ?? 8);
    const pageTexts: string[] = [];
    let nativePagesCount = 0;
    let ocrPagesCount = 0;
    let confSum = 0;
    let lastUsedPass = 'pdf-text';

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const basePct = Math.round(((pageNum - 1) / Math.max(1, totalPages)) * 100);
      const spanPct = Math.max(10, Math.round(100 / Math.max(1, totalPages)));
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const nativeText = reconstructPdfPageRows(textContent.items, baseViewport);

        if (nativeText.replace(/\s+/g, '').length >= 25) {
          pageTexts.push(nativeText);
          nativePagesCount += 1;
          confSum += 98;
          options.onProgress?.(Math.min(99, basePct + spanPct), `Read PDF page ${pageNum}/${totalPages}`);
          continue;
        }

        const ocrScale = 2.2;
        const viewport = page.getViewport({ scale: ocrScale });
        const colorCanvas = document.createElement('canvas');
        const flatCanvas = document.createElement('canvas');
        const sauvolaCanvas = document.createElement('canvas');
        colorCanvas.width = Math.max(1, Math.round(viewport.width));
        colorCanvas.height = Math.max(1, Math.round(viewport.height));
        flatCanvas.width = colorCanvas.width;
        flatCanvas.height = colorCanvas.height;
        sauvolaCanvas.width = colorCanvas.width;
        sauvolaCanvas.height = colorCanvas.height;

        try {
          const cCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
          const fCtx = flatCanvas.getContext('2d', { willReadFrequently: true });
          const sCtx = sauvolaCanvas.getContext('2d', { willReadFrequently: true });
          if (cCtx && fCtx && sCtx) {
            cCtx.fillStyle = '#FFFFFF';
            cCtx.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
            await page.render({ canvasContext: cCtx, viewport, canvas: colorCanvas }).promise;

            fCtx.drawImage(colorCanvas, 0, 0);
            const fData = fCtx.getImageData(0, 0, flatCanvas.width, flatCanvas.height);
            if (!isPageMostlyUniformWhite(fData.data, flatCanvas.width, flatCanvas.height)) {
              applyAdaptiveEnhance(fData.data, flatCanvas.width, flatCanvas.height, {
                strokeHeal: 0.2,
              });
              fCtx.putImageData(fData, 0, 0);
            }

            sCtx.drawImage(colorCanvas, 0, 0);
            const sData = sCtx.getImageData(0, 0, sauvolaCanvas.width, sauvolaCanvas.height);
            applySauvolaBinarization(sData.data, sauvolaCanvas.width, sauvolaCanvas.height, 0.14, 0.024);
            sCtx.putImageData(sData, 0, 0);

            const ocrRes = await runSmartDualPassOcr(
              flatCanvas,
              sauvolaCanvas,
              0,
              options.onProgress
                ? (pct, stage) =>
                    options.onProgress?.(
                      Math.min(99, basePct + Math.round((pct / 100) * spanPct)),
                      `Page ${pageNum}/${totalPages}: ${stage}`
                    )
                : undefined,
              colorCanvas,
              options.preferredMode ?? 'document'
            );

            const mergedPageText =
              ocrRes.text.trim().length >= nativeText.trim().length ? ocrRes.text.trim() : nativeText;
            if (mergedPageText) {
              pageTexts.push(mergedPageText);
            }
            ocrPagesCount += 1;
            confSum += ocrRes.confidence;
            lastUsedPass = ocrRes.usedPass;
          }
        } finally {
          colorCanvas.width = 0;
          colorCanvas.height = 0;
          flatCanvas.width = 0;
          flatCanvas.height = 0;
          sauvolaCanvas.width = 0;
          sauvolaCanvas.height = 0;
        }
      } finally {
        page.cleanup();
      }
    }

    const combinedText = pageTexts.join('\n\n').trim();
    const countedPages = Math.max(1, nativePagesCount + ocrPagesCount);
    const source: UniversalDocumentOcrResult['source'] =
      ocrPagesCount === 0
        ? 'pdf-text'
        : nativePagesCount === 0
          ? 'pdf-ocr'
          : 'pdf-hybrid';

    options.onProgress?.(100, 'Extraction complete');
    return {
      text: combinedText,
      confidence: Math.round(confSum / countedPages),
      source,
      usedPass: lastUsedPass,
      pageCount: doc.numPages,
      ocrPagesCount,
    };
  } finally {
    await loadingTask.destroy();
  }
}
