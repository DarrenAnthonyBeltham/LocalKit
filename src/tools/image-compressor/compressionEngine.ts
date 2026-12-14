import UPNG from 'upng-js';
import {
  PNG_PALETTE_LADDER,
  buildOutputName,
  computeResizeGeometry,
  qualityToPngColors,
  type CompressionMode,
  type CompressionRequest,
  type CompressionResponse,
  type CompressionResult,
  type OutputFormat,
  type ResizePreset,
} from './types';

interface PendingJob {
  resolve: (value: CompressionResponse) => void;
  reject: (reason: Error) => void;
}

export interface CompressOptions {
  mode: CompressionMode;
  quality: number;
  targetBytes: number | null;
  format: OutputFormat;
  resizePreset: ResizePreset;
  maxWidth: number | null;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  type: OutputFormat,
  quality: number
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode compressed image.'));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

function encodePngTargetSizeMain(
  rgbaBuffer: ArrayBuffer,
  width: number,
  height: number,
  targetBytes: number
): { blob: Blob; colors: number; targetMet: boolean; iterations: number } {
  let low = 0;
  let high = PNG_PALETTE_LADDER.length - 1;
  let bestBuffer: ArrayBuffer | null = null;
  let bestColors: number = PNG_PALETTE_LADDER[0];
  let smallestBuffer: ArrayBuffer | null = null;
  let smallestColors: number = PNG_PALETTE_LADDER[0];
  let iterations = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const colors = PNG_PALETTE_LADDER[mid];
    const encoded = UPNG.encode([rgbaBuffer], width, height, colors);
    iterations += 1;

    if (!smallestBuffer || encoded.byteLength < smallestBuffer.byteLength) {
      smallestBuffer = encoded;
      smallestColors = colors;
    }

    if (encoded.byteLength <= targetBytes) {
      bestBuffer = encoded;
      bestColors = colors;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const chosen =
    bestBuffer ?? smallestBuffer ?? UPNG.encode([rgbaBuffer], width, height, PNG_PALETTE_LADDER[0]);
  const chosenColors = bestBuffer ? bestColors : smallestColors;
  return {
    blob: new Blob([new Uint8Array(chosen)], { type: 'image/png' }),
    colors: chosenColors,
    targetMet: chosen.byteLength <= targetBytes,
    iterations,
  };
}

async function encodeLossyTargetSizeMain(
  canvas: HTMLCanvasElement,
  format: 'image/jpeg' | 'image/webp',
  targetBytes: number
): Promise<{ blob: Blob; quality: number; targetMet: boolean; iterations: number }> {
  let low = 0.05;
  let high = 0.98;
  let bestBlob: Blob | null = null;
  let bestQuality = low;
  let smallestBlob: Blob | null = null;
  let smallestQuality = low;
  let iterations = 0;

  for (let step = 0; step < 8; step += 1) {
    const mid = Number(((low + high) / 2).toFixed(3));
    const blob = await canvasToBlobAsync(canvas, format, mid);
    iterations += 1;

    if (!smallestBlob || blob.size < smallestBlob.size) {
      smallestBlob = blob;
      smallestQuality = mid;
    }

    if (blob.size <= targetBytes) {
      bestBlob = blob;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
    }

    if (high - low < 0.015) break;
  }

  if (bestBlob) {
    return { blob: bestBlob, quality: bestQuality, targetMet: true, iterations };
  }

  const minBlob = await canvasToBlobAsync(canvas, format, 0.05);
  iterations += 1;
  if (!smallestBlob || minBlob.size < smallestBlob.size) {
    smallestBlob = minBlob;
    smallestQuality = 0.05;
  }

  return {
    blob: smallestBlob,
    quality: smallestQuality,
    targetMet: smallestBlob.size <= targetBytes,
    iterations,
  };
}

async function compressOnMainThread(
  file: File,
  options: CompressOptions
): Promise<CompressionResult> {
  const bitmap = await createImageBitmap(file);
  try {
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const geom = computeResizeGeometry(
      originalWidth,
      originalHeight,
      options.resizePreset,
      options.maxWidth
    );

    const canvas = document.createElement('canvas');
    canvas.width = geom.dw;
    canvas.height = geom.dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (options.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, geom.dw, geom.dh);
    }

    ctx.drawImage(bitmap, geom.sx, geom.sy, geom.sw, geom.sh, 0, 0, geom.dw, geom.dh);

    const useTargetMode =
      options.mode === 'target-size' && options.targetBytes !== null && options.targetBytes > 0;

    if (options.format === 'image/png') {
      const imageData = ctx.getImageData(0, 0, geom.dw, geom.dh);
      const rgbaCopy = new Uint8Array(imageData.data);

      if (useTargetMode && options.targetBytes) {
        const search = encodePngTargetSizeMain(
          rgbaCopy.buffer,
          geom.dw,
          geom.dh,
          options.targetBytes
        );
        return {
          blob: search.blob,
          outputName: buildOutputName(file.name, options.format),
          width: geom.dw,
          height: geom.dh,
          originalWidth,
          originalHeight,
          usedQuantization: search.colors > 0,
          appliedQuality: search.colors === 0 ? 1 : Number((search.colors / 256).toFixed(2)),
          appliedPngColors: search.colors,
          targetMet: search.targetMet,
          iterations: search.iterations,
          engine: 'main-thread',
        };
      }

      const pngColors = qualityToPngColors(options.quality);
      const pngBuffer = UPNG.encode([rgbaCopy.buffer], geom.dw, geom.dh, pngColors);
      const blob = new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' });
      return {
        blob,
        outputName: buildOutputName(file.name, options.format),
        width: geom.dw,
        height: geom.dh,
        originalWidth,
        originalHeight,
        usedQuantization: pngColors > 0,
        appliedQuality: options.quality,
        appliedPngColors: pngColors,
        targetMet: null,
        iterations: 1,
        engine: 'main-thread',
      };
    }

    if (useTargetMode && options.targetBytes) {
      const search = await encodeLossyTargetSizeMain(canvas, options.format, options.targetBytes);
      return {
        blob: search.blob,
        outputName: buildOutputName(file.name, options.format),
        width: geom.dw,
        height: geom.dh,
        originalWidth,
        originalHeight,
        usedQuantization: false,
        appliedQuality: search.quality,
        appliedPngColors: 0,
        targetMet: search.targetMet,
        iterations: search.iterations,
        engine: 'main-thread',
      };
    }

    const blob = await canvasToBlobAsync(canvas, options.format, options.quality);
    return {
      blob,
      outputName: buildOutputName(file.name, options.format),
      width: geom.dw,
      height: geom.dh,
      originalWidth,
      originalHeight,
      usedQuantization: false,
      appliedQuality: options.quality,
      appliedPngColors: 0,
      targetMet: null,
      iterations: 1,
      engine: 'main-thread',
    };
  } finally {
    bitmap.close();
  }
}

export class CompressionEngine {
  private worker: Worker | null = null;
  private workerDisabled = false;
  private pending = new Map<string, PendingJob>();

  private ensureWorker(): Worker | null {
    if (this.workerDisabled) return null;
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      this.workerDisabled = true;
      return null;
    }
    if (this.worker) return this.worker;

    try {
      const worker = new Worker(new URL('./compressWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent) => {
        const res = event.data as CompressionResponse;
        const job = this.pending.get(res.id);
        if (!job) return;
        this.pending.delete(res.id);
        job.resolve(res);
      };
      worker.onerror = () => {
        this.disableWorker(new Error('Web Worker failed; falling back to main thread.'));
      };
      worker.onmessageerror = () => {
        this.disableWorker(new Error('Web Worker message error; falling back to main thread.'));
      };
      this.worker = worker;
      return worker;
    } catch {
      this.workerDisabled = true;
      return null;
    }
  }

  private disableWorker(error: Error): void {
    this.workerDisabled = true;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const job of this.pending.values()) {
      job.reject(error);
    }
    this.pending.clear();
  }

  async compress(file: File, options: CompressOptions): Promise<CompressionResult> {
    const worker = this.ensureWorker();
    if (worker) {
      try {
        const id = crypto.randomUUID();
        const buffer = await file.arrayBuffer();
        const pngColors = options.format === 'image/png' ? qualityToPngColors(options.quality) : 0;

        const response = await new Promise<CompressionResponse>((resolve, reject) => {
          this.pending.set(id, { resolve, reject });
          const request: CompressionRequest = {
            id,
            buffer,
            mimeType: file.type || 'image/png',
            mode: options.mode,
            quality: options.quality,
            targetBytes: options.targetBytes,
            format: options.format,
            resizePreset: options.resizePreset,
            maxWidth: options.maxWidth,
            pngColors,
          };
          worker.postMessage(request, [buffer]);
        });

        if (response.ok) {
          const blob = new Blob([new Uint8Array(response.buffer)], {
            type: response.mimeType,
          });
          return {
            blob,
            outputName: buildOutputName(file.name, options.format),
            width: response.width,
            height: response.height,
            originalWidth: response.originalWidth,
            originalHeight: response.originalHeight,
            usedQuantization: response.usedQuantization,
            appliedQuality: response.appliedQuality,
            appliedPngColors: response.appliedPngColors,
            targetMet: response.targetMet,
            iterations: response.iterations,
            engine: 'worker',
          };
        }
      } catch {
        this.workerDisabled = true;
      }
    }

    return compressOnMainThread(file, options);
  }

  dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pending.clear();
  }
}
