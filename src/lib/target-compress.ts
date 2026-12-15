export interface TargetCompressOptions {
  maxBytes: number;
  renderAtQuality: (quality: number) => Promise<Blob>;
  minQuality?: number;
  maxQuality?: number;
  maxIterations?: number;
  toleranceRatio?: number;
}

export interface TargetCompressResult {
  blob: Blob;
  quality: number;
  bytes: number;
  iterations: number;
  metTarget: boolean;
}

export async function compressToTargetSize(
  options: TargetCompressOptions
): Promise<TargetCompressResult> {
  const maxBytes = Math.max(1, Math.round(options.maxBytes));
  const minQ = Math.max(0.01, Math.min(1, options.minQuality ?? 0.05));
  const maxQ = Math.max(minQ, Math.min(1, options.maxQuality ?? 0.95));
  const maxIterations = Math.min(Math.max(1, Math.round(options.maxIterations ?? 7)), 7);
  const toleranceRatio = Math.max(0, Math.min(0.5, options.toleranceRatio ?? 0.02));
  const targetFloor = maxBytes * (1 - toleranceRatio);

  let iterations = 0;

  const firstBlob = await options.renderAtQuality(maxQ);
  iterations += 1;

  if (firstBlob.size <= maxBytes) {
    return {
      blob: firstBlob,
      quality: maxQ,
      bytes: firstBlob.size,
      iterations,
      metTarget: true,
    };
  }

  let bestUnderTarget: { blob: Blob; quality: number } | null = null;
  let smallestOverall: { blob: Blob; quality: number } = {
    blob: firstBlob,
    quality: maxQ,
  };

  let low = minQ;
  let high = maxQ;

  while (iterations < maxIterations) {
    const hasMatch: boolean = bestUnderTarget !== null;
    const isFinalProbe: boolean = iterations === maxIterations - 1 && !hasMatch;
    const candidateQ: number = isFinalProbe
      ? minQ
      : Math.round(((low + high) / 2) * 1000) / 1000;

    const blob = await options.renderAtQuality(candidateQ);
    iterations += 1;

    if (blob.size < smallestOverall.blob.size) {
      smallestOverall = { blob, quality: candidateQ };
    }

    if (blob.size <= maxBytes) {
      if (!bestUnderTarget || candidateQ > bestUnderTarget.quality) {
        bestUnderTarget = { blob, quality: candidateQ };
      }
      if (blob.size >= targetFloor) {
        break;
      }
      low = candidateQ;
    } else {
      high = candidateQ;
    }

    if (high - low <= 0.005) {
      break;
    }
  }

  const chosen = bestUnderTarget ?? smallestOverall;
  return {
    blob: chosen.blob,
    quality: chosen.quality,
    bytes: chosen.blob.size,
    iterations,
    metTarget: chosen.blob.size <= maxBytes,
  };
}
