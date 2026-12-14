import UPNG from 'upng-js';
import {
  PNG_PALETTE_LADDER,
  computeResizeGeometry,
  type CompressionRequest,
  type CompressionResponse,
} from './types';

interface BrowserWorkerScope {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: CompressionResponse, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as BrowserWorkerScope;

function encodePngTargetSize(
  rgbaBuffer: ArrayBuffer,
  width: number,
  height: number,
  targetBytes: number
): { buffer: ArrayBuffer; colors: number; targetMet: boolean; iterations: number } {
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

  if (bestBuffer) {
    return { buffer: bestBuffer, colors: bestColors, targetMet: true, iterations };
  }

  const fallback = smallestBuffer ?? UPNG.encode([rgbaBuffer], width, height, PNG_PALETTE_LADDER[0]);
  return {
    buffer: fallback,
    colors: smallestColors,
    targetMet: fallback.byteLength <= targetBytes,
    iterations,
  };
}

async function encodeLossyTargetSize(
  canvas: OffscreenCanvas,
  format: 'image/jpeg' | 'image/webp',
  targetBytes: number
): Promise<{ buffer: ArrayBuffer; quality: number; targetMet: boolean; iterations: number }> {
  let low = 0.05;
  let high = 0.98;
  let bestBuffer: ArrayBuffer | null = null;
  let bestQuality = low;
  let smallestBuffer: ArrayBuffer | null = null;
  let smallestQuality = low;
  let iterations = 0;

  for (let step = 0; step < 8; step += 1) {
    const mid = Number(((low + high) / 2).toFixed(3));
    const blob = await canvas.convertToBlob({ type: format, quality: mid });
    const outBuffer = await blob.arrayBuffer();
    iterations += 1;

    if (!smallestBuffer || outBuffer.byteLength < smallestBuffer.byteLength) {
      smallestBuffer = outBuffer;
      smallestQuality = mid;
    }

    if (outBuffer.byteLength <= targetBytes) {
      bestBuffer = outBuffer;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
    }

    if (high - low < 0.015) break;
  }

  if (bestBuffer) {
    return { buffer: bestBuffer, quality: bestQuality, targetMet: true, iterations };
  }

  const minBlob = await canvas.convertToBlob({ type: format, quality: 0.05 });
  const minBuffer = await minBlob.arrayBuffer();
  iterations += 1;

  if (!smallestBuffer || minBuffer.byteLength < smallestBuffer.byteLength) {
    smallestBuffer = minBuffer;
    smallestQuality = 0.05;
  }

  return {
    buffer: smallestBuffer,
    quality: smallestQuality,
    targetMet: smallestBuffer.byteLength <= targetBytes,
    iterations,
  };
}

async function handleCompression(req: CompressionRequest): Promise<void> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: 'OffscreenCanvas is unavailable in this worker environment.',
    });
    return;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    const sourceBlob = new Blob([new Uint8Array(req.buffer)], {
      type: req.mimeType || 'image/png',
    });
    bitmap = await createImageBitmap(sourceBlob);

    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const geom = computeResizeGeometry(
      originalWidth,
      originalHeight,
      req.resizePreset,
      req.maxWidth
    );

    const canvas = new OffscreenCanvas(geom.dw, geom.dh);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('OffscreenCanvas 2D context is unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (req.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, geom.dw, geom.dh);
    }

    ctx.drawImage(bitmap, geom.sx, geom.sy, geom.sw, geom.sh, 0, 0, geom.dw, geom.dh);

    const useTargetMode =
      req.mode === 'target-size' && req.targetBytes !== null && req.targetBytes > 0;

    if (req.format === 'image/png') {
      const imageData = ctx.getImageData(0, 0, geom.dw, geom.dh);
      const rgbaCopy = new Uint8Array(imageData.data);

      if (useTargetMode && req.targetBytes) {
        const search = encodePngTargetSize(rgbaCopy.buffer, geom.dw, geom.dh, req.targetBytes);
        workerScope.postMessage(
          {
            id: req.id,
            ok: true,
            buffer: search.buffer,
            mimeType: 'image/png',
            width: geom.dw,
            height: geom.dh,
            originalWidth,
            originalHeight,
            usedQuantization: search.colors > 0,
            appliedQuality: search.colors === 0 ? 1 : Number((search.colors / 256).toFixed(2)),
            appliedPngColors: search.colors,
            targetMet: search.targetMet,
            iterations: search.iterations,
          },
          [search.buffer]
        );
        return;
      }

      const pngBuffer = UPNG.encode([rgbaCopy.buffer], geom.dw, geom.dh, req.pngColors);
      workerScope.postMessage(
        {
          id: req.id,
          ok: true,
          buffer: pngBuffer,
          mimeType: 'image/png',
          width: geom.dw,
          height: geom.dh,
          originalWidth,
          originalHeight,
          usedQuantization: req.pngColors > 0,
          appliedQuality: req.quality,
          appliedPngColors: req.pngColors,
          targetMet: null,
          iterations: 1,
        },
        [pngBuffer]
      );
      return;
    }

    if (useTargetMode && req.targetBytes) {
      const search = await encodeLossyTargetSize(canvas, req.format, req.targetBytes);
      workerScope.postMessage(
        {
          id: req.id,
          ok: true,
          buffer: search.buffer,
          mimeType: req.format,
          width: geom.dw,
          height: geom.dh,
          originalWidth,
          originalHeight,
          usedQuantization: false,
          appliedQuality: search.quality,
          appliedPngColors: 0,
          targetMet: search.targetMet,
          iterations: search.iterations,
        },
        [search.buffer]
      );
      return;
    }

    const encodedBlob = await canvas.convertToBlob({
      type: req.format,
      quality: req.quality,
    });
    const outBuffer = await encodedBlob.arrayBuffer();
    workerScope.postMessage(
      {
        id: req.id,
        ok: true,
        buffer: outBuffer,
        mimeType: req.format,
        width: geom.dw,
        height: geom.dh,
        originalWidth,
        originalHeight,
        usedQuantization: false,
        appliedQuality: req.quality,
        appliedPngColors: 0,
        targetMet: null,
        iterations: 1,
      },
      [outBuffer]
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Worker compression failed.';
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: message,
    });
  } finally {
    if (bitmap) {
      bitmap.close();
    }
  }
}

workerScope.onmessage = (event: MessageEvent) => {
  void handleCompression(event.data as CompressionRequest);
};
