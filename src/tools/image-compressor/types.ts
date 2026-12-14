export type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export type CompressionMode = 'quality' | 'target-size';

export type ResizePreset = 'original' | 'web-1920' | 'og-1200x630' | 'square-1080';

export interface ImageMetadataSummary {
  container: string;
  hasExif: boolean;
  hasGps: boolean;
  hasIccProfile: boolean;
  hasTextChunks: boolean;
  orientation: number | null;
  camera: string | null;
  colorDepth: string | null;
  detectedTags: string[];
}

export interface ResizeGeometry {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

export interface CompressionRequest {
  id: string;
  buffer: ArrayBuffer;
  mimeType: string;
  mode: CompressionMode;
  quality: number;
  targetBytes: number | null;
  format: OutputFormat;
  resizePreset: ResizePreset;
  maxWidth: number | null;
  pngColors: number;
}

export type CompressionResponse =
  | {
      id: string;
      ok: true;
      buffer: ArrayBuffer;
      mimeType: OutputFormat;
      width: number;
      height: number;
      originalWidth: number;
      originalHeight: number;
      usedQuantization: boolean;
      appliedQuality: number;
      appliedPngColors: number;
      targetMet: boolean | null;
      iterations: number;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

export interface CompressionResult {
  blob: Blob;
  outputName: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  usedQuantization: boolean;
  appliedQuality: number;
  appliedPngColors: number;
  targetMet: boolean | null;
  iterations: number;
  engine: 'worker' | 'main-thread';
}

export interface ImageItem {
  id: string;
  file: File;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  originalUrl: string;
  compressedBlob: Blob;
  compressedSize: number;
  previewUrl: string;
  outputName: string;
  width: number;
  height: number;
  outputFormat: OutputFormat;
  usedQuantization: boolean;
  appliedQuality: number;
  appliedPngColors: number;
  targetMet: boolean | null;
  iterations: number;
  resizePreset: ResizePreset;
  metadata: ImageMetadataSummary;
}

export const PNG_PALETTE_LADDER = [8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 0] as const;

export function formatBytes(bytes: number): string {
  const abs = Math.abs(bytes);
  const sign = bytes < 0 ? '-' : '';
  if (abs < 1024) return `${sign}${abs} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KB`;
  return `${sign}${(abs / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatMegapixels(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '0.00 MP';
  const mp = (width * height) / 1_000_000;
  return `${mp.toFixed(2)} MP`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '—';
  const divisor = gcd(width, height);
  const rw = Math.round(width / divisor);
  const rh = Math.round(height / divisor);
  const decimal = (width / height).toFixed(2);
  if (rw <= 32 && rh <= 32) {
    return `${rw}:${rh} (${decimal})`;
  }
  return `${decimal}:1`;
}

export function formatMimeLabel(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'JPEG';
  if (lower.includes('png')) return 'PNG';
  if (lower.includes('webp')) return 'WebP';
  if (lower.includes('avif')) return 'AVIF';
  if (lower.includes('gif')) return 'GIF';
  return 'IMG';
}

export function qualityToPngColors(quality: number): number {
  if (quality >= 0.99) return 0;
  return Math.max(16, Math.min(256, Math.round(quality * 256)));
}

export function getExtensionForFormat(format: OutputFormat): string {
  if (format === 'image/webp') return 'webp';
  if (format === 'image/jpeg') return 'jpg';
  return 'png';
}

export function buildOutputName(
  originalName: string,
  format: OutputFormat,
  pattern = '',
  index = 1
): string {
  const ext = getExtensionForFormat(format);
  const cleaned = originalName.trim() || 'image';
  const stem = cleaned.replace(/\.[^.]+$/, '') || 'image';
  const trimmedPattern = pattern.trim();

  if (!trimmedPattern) {
    return `${stem}.${ext}`;
  }

  const padded = String(index).padStart(2, '0');
  const replaced = trimmedPattern
    .replace(/\{name\}/gi, stem)
    .replace(/\{nn\}/gi, padded)
    .replace(/\{n\}/gi, String(index))
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\.(jpe?g|png|webp|avif|gif)$/i, '')
    .trim();

  const finalStem = replaced || `${stem}-${index}`;
  return `${finalStem}.${ext}`;
}

function computeCoverCrop(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number
): ResizeGeometry {
  const srcRatio = srcW / srcH;
  const targetRatio = targetW / targetH;
  if (srcRatio > targetRatio) {
    const sw = Math.max(1, Math.round(srcH * targetRatio));
    const sx = Math.max(0, Math.floor((srcW - sw) / 2));
    return { sx, sy: 0, sw, sh: srcH, dw: targetW, dh: targetH };
  }
  const sh = Math.max(1, Math.round(srcW / targetRatio));
  const sy = Math.max(0, Math.floor((srcH - sh) / 2));
  return { sx: 0, sy, sw: srcW, sh, dw: targetW, dh: targetH };
}

export function computeResizeGeometry(
  srcW: number,
  srcH: number,
  preset: ResizePreset,
  maxWidth: number | null
): ResizeGeometry {
  if (preset === 'og-1200x630') {
    return computeCoverCrop(srcW, srcH, 1200, 630);
  }
  if (preset === 'square-1080') {
    return computeCoverCrop(srcW, srcH, 1080, 1080);
  }
  if (preset === 'web-1920') {
    if (srcW > 1920) {
      const dh = Math.max(1, Math.round((srcH * 1920) / srcW));
      return { sx: 0, sy: 0, sw: srcW, sh: srcH, dw: 1920, dh };
    }
    return { sx: 0, sy: 0, sw: srcW, sh: srcH, dw: srcW, dh: srcH };
  }
  if (maxWidth && maxWidth > 0 && srcW > maxWidth) {
    const dw = Math.round(maxWidth);
    const dh = Math.max(1, Math.round((srcH * dw) / srcW));
    return { sx: 0, sy: 0, sw: srcW, sh: srcH, dw, dh };
  }
  return { sx: 0, sy: 0, sw: srcW, sh: srcH, dw: srcW, dh: srcH };
}
