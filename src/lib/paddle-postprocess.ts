export interface DetectedBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  score: number;
}

export interface RecognizedLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  text: string;
  confidence: number;
}

export interface NormalizedTextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  midY: number;
}

export interface DetectionTensorResult {
  data: Float32Array;
  dims: [number, number, number, number];
  resizedW: number;
  resizedH: number;
  scaleX: number;
  scaleY: number;
}

export interface CropTensorItem {
  boxIndex: number;
  data: Float32Array;
  width: number;
  height: number;
}

export interface VerticalStrip {
  yStart: number;
  yEnd: number;
  height: number;
}

const DET_MEAN_R = 0.485;
const DET_MEAN_G = 0.456;
const DET_MEAN_B = 0.406;
const DET_STD_R = 0.229;
const DET_STD_G = 0.224;
const DET_STD_B = 0.225;

export function rotateRgba90Cw(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const outW = height;
  const outH = width;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < height; y += 1) {
    const srcRow = y * width;
    const dstX = height - 1 - y;
    for (let x = 0; x < width; x += 1) {
      const s = (srcRow + x) * 4;
      const d = (x * outW + dstX) * 4;
      out[d] = rgba[s];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s + 2];
      out[d + 3] = rgba[s + 3];
    }
  }
  return { rgba: out, width: outW, height: outH };
}

export function rotateRgba270Cw(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const outW = height;
  const outH = width;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < height; y += 1) {
    const srcRow = y * width;
    for (let x = 0; x < width; x += 1) {
      const s = (srcRow + x) * 4;
      const dstY = width - 1 - x;
      const d = (dstY * outW + y) * 4;
      out[d] = rgba[s];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s + 2];
      out[d + 3] = rgba[s + 3];
    }
  }
  return { rgba: out, width: outW, height: outH };
}

export function rotateRgba180(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(totalPixels * 4);
  for (let i = 0; i < totalPixels; i += 1) {
    const s = i * 4;
    const d = (totalPixels - 1 - i) * 4;
    out[d] = rgba[s];
    out[d + 1] = rgba[s + 1];
    out[d + 2] = rgba[s + 2];
    out[d + 3] = rgba[s + 3];
  }
  return { rgba: out, width, height };
}

export function isPredominantlyVerticalBoxes(boxes: readonly DetectedBox[]): boolean {
  let verticalCount = 0;
  let horizontalCount = 0;
  for (const b of boxes) {
    const bw = b.x1 - b.x0;
    const bh = b.y1 - b.y0;
    if (bh > bw * 1.35) {
      verticalCount += 1;
    } else if (bw > bh * 1.2) {
      horizontalCount += 1;
    }
  }
  return verticalCount >= 4 && verticalCount > horizontalCount * 1.25;
}

export function planVerticalStrips(width: number, height: number): VerticalStrip[] {
  if (width <= 0 || height <= 0 || height / width <= 2.6) {
    return [{ yStart: 0, yEnd: height, height }];
  }

  const stripH = Math.max(640, Math.min(1800, Math.round(width * 2.0)));
  const overlap = Math.max(96, Math.round(stripH * 0.16));
  const step = Math.max(256, stripH - overlap);
  const strips: VerticalStrip[] = [];

  for (let y = 0; y < height; y += step) {
    const yEnd = Math.min(height, y + stripH);
    const yStart = yEnd === height ? Math.max(0, height - stripH) : y;
    strips.push({ yStart, yEnd, height: yEnd - yStart });
    if (yEnd >= height) break;
  }

  return strips;
}

export function sliceRgbaStrip(
  rgba: Uint8ClampedArray,
  width: number,
  yStart: number,
  stripHeight: number
): Uint8ClampedArray {
  const rowBytes = width * 4;
  const startByte = yStart * rowBytes;
  const endByte = startByte + stripHeight * rowBytes;
  return rgba.subarray(startByte, endByte);
}

export function buildDetectionTensor(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxSideLen: number
): DetectionTensorResult {
  const maxDim = Math.max(srcW, srcH, 1);
  const ratio = maxDim > maxSideLen ? maxSideLen / maxDim : 1;
  const rawW = Math.max(32, Math.round(srcW * ratio));
  const rawH = Math.max(32, Math.round(srcH * ratio));
  const resizedW = Math.max(32, Math.round(rawW / 32) * 32);
  const resizedH = Math.max(32, Math.round(rawH / 32) * 32);

  const area = resizedW * resizedH;
  const data = new Float32Array(3 * area);
  const invW = srcW / resizedW;
  const invH = srcH / resizedH;
  const maxSrcX = srcW - 1;
  const maxSrcY = srcH - 1;

  for (let y = 0; y < resizedH; y += 1) {
    const sy = (y + 0.5) * invH - 0.5;
    const y0 = sy < 0 ? 0 : sy >= maxSrcY ? maxSrcY : Math.floor(sy);
    const y1 = y0 < maxSrcY ? y0 + 1 : maxSrcY;
    const fy = sy < 0 ? 0 : sy >= maxSrcY ? 0 : sy - y0;
    const wy0 = 1 - fy;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;
    const dstRow = y * resizedW;

    for (let x = 0; x < resizedW; x += 1) {
      const sx = (x + 0.5) * invW - 0.5;
      const x0 = sx < 0 ? 0 : sx >= maxSrcX ? maxSrcX : Math.floor(sx);
      const x1 = x0 < maxSrcX ? x0 + 1 : maxSrcX;
      const fx = sx < 0 ? 0 : sx >= maxSrcX ? 0 : sx - x0;
      const wx0 = 1 - fx;

      const i00 = (row0 + x0) * 4;
      const i10 = (row0 + x1) * 4;
      const i01 = (row1 + x0) * 4;
      const i11 = (row1 + x1) * 4;

      const w00 = wx0 * wy0;
      const w10 = fx * wy0;
      const w01 = wx0 * fy;
      const w11 = fx * fy;

      const r =
        (rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11) / 255;
      const g =
        (rgba[i00 + 1] * w00 +
          rgba[i10 + 1] * w10 +
          rgba[i01 + 1] * w01 +
          rgba[i11 + 1] * w11) /
        255;
      const b =
        (rgba[i00 + 2] * w00 +
          rgba[i10 + 2] * w10 +
          rgba[i01 + 2] * w01 +
          rgba[i11 + 2] * w11) /
        255;

      const outIdx = dstRow + x;
      data[outIdx] = (r - DET_MEAN_R) / DET_STD_R;
      data[area + outIdx] = (g - DET_MEAN_G) / DET_STD_G;
      data[2 * area + outIdx] = (b - DET_MEAN_B) / DET_STD_B;
    }
  }

  return {
    data,
    dims: [1, 3, resizedH, resizedW],
    resizedW,
    resizedH,
    scaleX: srcW / resizedW,
    scaleY: srcH / resizedH,
  };
}

export interface DbNetOptions {
  thresh?: number;
  boxThresh?: number;
  unclipRatio?: number;
  minBoxPixels?: number;
  maxCandidates?: number;
}

export function extractTextBoxesFromProbMap(
  probMap: Float32Array,
  mapW: number,
  mapH: number,
  srcW: number,
  srcH: number,
  options: DbNetOptions = {}
): DetectedBox[] {
  const thresh = options.thresh ?? 0.3;
  const boxThresh = options.boxThresh ?? 0.52;
  const unclipRatio = options.unclipRatio ?? 1.65;
  const minBoxPixels = options.minBoxPixels ?? 4;
  const maxCandidates = options.maxCandidates ?? 800;

  const total = mapW * mapH;
  const visited = new Uint8Array(total);
  const stack = new Int32Array(total);
  const scaleX = srcW / mapW;
  const scaleY = srcH / mapH;
  const rawBoxes: DetectedBox[] = [];

  for (let start = 0; start < total; start += 1) {
    if (visited[start] || probMap[start] <= thresh) continue;

    let sp = 0;
    stack[sp++] = start;
    visited[start] = 1;

    let minX = mapW;
    let maxX = 0;
    let minY = mapH;
    let maxY = 0;
    let count = 0;
    let scoreSum = 0;

    while (sp > 0) {
      const idx = stack[--sp];
      const y = Math.floor(idx / mapW);
      const x = idx - y * mapW;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      count += 1;
      scoreSum += probMap[idx];

      if (x > 0) {
        const left = idx - 1;
        if (!visited[left] && probMap[left] > thresh) {
          visited[left] = 1;
          stack[sp++] = left;
        }
      }
      if (x + 1 < mapW) {
        const right = idx + 1;
        if (!visited[right] && probMap[right] > thresh) {
          visited[right] = 1;
          stack[sp++] = right;
        }
      }
      if (y > 0) {
        const up = idx - mapW;
        if (!visited[up] && probMap[up] > thresh) {
          visited[up] = 1;
          stack[sp++] = up;
        }
      }
      if (y + 1 < mapH) {
        const down = idx + mapW;
        if (!visited[down] && probMap[down] > thresh) {
          visited[down] = 1;
          stack[sp++] = down;
        }
      }
    }

    if (count < minBoxPixels) continue;

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (bw < 1 || bh < 2 || (bw < 2 && bh < 4)) continue;

    const meanScore = scoreSum / count;
    if (meanScore < boxThresh) continue;

    const boxArea = bw * bh;
    const perimeter = 2 * (bw + bh);
    const unclipDist = Math.max(1.5, (boxArea * unclipRatio) / Math.max(1, perimeter));
    const narrowBoostX = bw <= bh * 0.85 ? Math.max(2.0, bh * 0.32) : 0;
    const expandX = Math.max(1.5, unclipDist * 0.96, narrowBoostX);
    const expandY = Math.max(1.6, unclipDist * 1.12);

    const x0 = Math.max(0, Math.floor((minX - expandX) * scaleX));
    const y0 = Math.max(0, Math.floor((minY - expandY) * scaleY));
    const x1 = Math.min(srcW, Math.ceil((maxX + 1 + expandX) * scaleX));
    const y1 = Math.min(srcH, Math.ceil((maxY + 1 + expandY) * scaleY));

    if (x1 - x0 < 4 || y1 - y0 < 4) continue;
    rawBoxes.push({ x0, y0, x1, y1, score: meanScore });
  }

  rawBoxes.sort((a, b) => b.score - a.score);
  const capped = rawBoxes.slice(0, maxCandidates);
  const kept: DetectedBox[] = [];

  for (const box of capped) {
    let duplicate = false;
    const areaA = Math.max(1, (box.x1 - box.x0) * (box.y1 - box.y0));
    for (const existing of kept) {
      const ix0 = Math.max(box.x0, existing.x0);
      const iy0 = Math.max(box.y0, existing.y0);
      const ix1 = Math.min(box.x1, existing.x1);
      const iy1 = Math.min(box.y1, existing.y1);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      const inter = (ix1 - ix0) * (iy1 - iy0);
      const areaB = Math.max(1, (existing.x1 - existing.x0) * (existing.y1 - existing.y0));
      const iou = inter / (areaA + areaB - inter);
      const containment = inter / Math.min(areaA, areaB);
      if (iou > 0.65 || containment > 0.85) {
        duplicate = true;
        break;
      }
    }
    if (!duplicate) {
      kept.push(box);
    }
  }

  kept.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  return kept;
}

export function extractCropTensor(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  box: DetectedBox,
  boxIndex: number,
  recHeight = 48,
  maxRecWidth = 1024
): CropTensorItem | null {
  const boxW = box.x1 - box.x0;
  const boxH = box.y1 - box.y0;
  const isNarrowBox = boxW < boxH * 1.15;
  const padX = isNarrowBox
    ? Math.max(3, Math.round(boxH * 0.18))
    : Math.max(2, Math.round(boxH * 0.12));
  const padY = Math.max(1, Math.round(boxH * 0.08));
  const x0 = Math.max(0, Math.floor(box.x0 - padX));
  const y0 = Math.max(0, Math.floor(box.y0 - padY));
  const x1 = Math.min(imgW, Math.ceil(box.x1 + padX));
  const y1 = Math.min(imgH, Math.ceil(box.y1 + padY));
  const cropW = x1 - x0;
  const cropH = y1 - y0;

  if (cropW < 2 || cropH < 2) return null;

  const aspect = cropW / cropH;
  const targetW = Math.max(16, Math.min(maxRecWidth, Math.ceil(recHeight * aspect)));
  const area = targetW * recHeight;
  const data = new Float32Array(3 * area);
  const invX = cropW / targetW;
  const invY = cropH / recHeight;
  const maxLocalX = cropW - 1;
  const maxLocalY = cropH - 1;

  for (let y = 0; y < recHeight; y += 1) {
    const sy = (y + 0.5) * invY - 0.5;
    const ly0 = sy < 0 ? 0 : sy >= maxLocalY ? maxLocalY : Math.floor(sy);
    const ly1 = ly0 < maxLocalY ? ly0 + 1 : maxLocalY;
    const fy = sy < 0 ? 0 : sy >= maxLocalY ? 0 : sy - ly0;
    const wy0 = 1 - fy;
    const row0 = (y0 + ly0) * imgW;
    const row1 = (y0 + ly1) * imgW;
    const dstRow = y * targetW;

    for (let x = 0; x < targetW; x += 1) {
      const sx = (x + 0.5) * invX - 0.5;
      const lx0 = sx < 0 ? 0 : sx >= maxLocalX ? maxLocalX : Math.floor(sx);
      const lx1 = lx0 < maxLocalX ? lx0 + 1 : maxLocalX;
      const fx = sx < 0 ? 0 : sx >= maxLocalX ? 0 : sx - lx0;
      const wx0 = 1 - fx;

      const i00 = (row0 + x0 + lx0) * 4;
      const i10 = (row0 + x0 + lx1) * 4;
      const i01 = (row1 + x0 + lx0) * 4;
      const i11 = (row1 + x0 + lx1) * 4;

      const w00 = wx0 * wy0;
      const w10 = fx * wy0;
      const w01 = wx0 * fy;
      const w11 = fx * fy;

      const r =
        (rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11) / 255;
      const g =
        (rgba[i00 + 1] * w00 +
          rgba[i10 + 1] * w10 +
          rgba[i01 + 1] * w01 +
          rgba[i11 + 1] * w11) /
        255;
      const b =
        (rgba[i00 + 2] * w00 +
          rgba[i10 + 2] * w10 +
          rgba[i01 + 2] * w01 +
          rgba[i11 + 2] * w11) /
        255;

      const outIdx = dstRow + x;
      data[outIdx] = (r - 0.5) / 0.5;
      data[area + outIdx] = (g - 0.5) / 0.5;
      data[2 * area + outIdx] = (b - 0.5) / 0.5;
    }
  }

  return { boxIndex, data, width: targetW, height: recHeight };
}

export function packRecognitionBatch(
  crops: readonly CropTensorItem[],
  recHeight = 48
): { data: Float32Array; dims: [number, number, number, number] } {
  let maxW = 32;
  for (const crop of crops) {
    if (crop.width > maxW) maxW = crop.width;
  }
  const batchW = Math.ceil(maxW / 4) * 4;
  const batchSize = crops.length;
  const planeSize = recHeight * batchW;
  const sampleSize = 3 * planeSize;
  const data = new Float32Array(batchSize * sampleSize);

  for (let b = 0; b < batchSize; b += 1) {
    const crop = crops[b];
    const srcPlane = crop.width * recHeight;
    const sampleOffset = b * sampleSize;
    for (let c = 0; c < 3; c += 1) {
      const srcChan = c * srcPlane;
      const dstChan = sampleOffset + c * planeSize;
      for (let y = 0; y < recHeight; y += 1) {
        const srcRow = srcChan + y * crop.width;
        const dstRow = dstChan + y * batchW;
        data.set(crop.data.subarray(srcRow, srcRow + crop.width), dstRow);
      }
    }
  }

  return { data, dims: [batchSize, 3, recHeight, batchW] };
}

export function buildVocabForOutputSize(dictLines: readonly string[], vocabSize: number): string[] {
  if (vocabSize === dictLines.length + 2) {
    return ['', ...dictLines, ' '];
  }
  if (vocabSize === dictLines.length + 1) {
    return ['', ...dictLines];
  }
  if (vocabSize === dictLines.length) {
    return [...dictLines];
  }
  const vocab = ['', ...dictLines, ' '];
  while (vocab.length < vocabSize) {
    vocab.push('');
  }
  return vocab;
}

export function decodeCtcBatch(
  outputData: Float32Array,
  batchSize: number,
  timeSteps: number,
  vocabSize: number,
  dictLines: readonly string[]
): Array<{ text: string; confidence: number }> {
  const vocab = buildVocabForOutputSize(dictLines, vocabSize);
  const results: Array<{ text: string; confidence: number }> = [];
  const sampleStride = timeSteps * vocabSize;

  for (let b = 0; b < batchSize; b += 1) {
    const base = b * sampleStride;
    let prevIdx = -1;
    let text = '';
    let scoreSum = 0;
    let charCount = 0;

    for (let t = 0; t < timeSteps; t += 1) {
      const stepOffset = base + t * vocabSize;
      let bestIdx = 0;
      let bestVal = outputData[stepOffset];
      let minVal = bestVal;

      for (let c = 1; c < vocabSize; c += 1) {
        const val = outputData[stepOffset + c];
        if (val > bestVal) {
          bestVal = val;
          bestIdx = c;
        }
        if (val < minVal) {
          minVal = val;
        }
      }

      if (bestIdx !== 0 && bestIdx !== prevIdx) {
        const ch = vocab[bestIdx] ?? '';
        if (ch) {
          text += ch;
          let prob = bestVal;
          if (bestVal > 1.001 || minVal < -0.001) {
            let expSum = 0;
            for (let c = 0; c < vocabSize; c += 1) {
              expSum += Math.exp(outputData[stepOffset + c] - bestVal);
            }
            prob = expSum > 0 ? 1 / expSum : 0;
          }
          scoreSum += Math.max(0, Math.min(1, prob));
          charCount += 1;
        }
      }
      prevIdx = bestIdx;
    }

    const cleaned = text.trim();
    const confidence = charCount > 0 ? Math.round((scoreSum / charCount) * 100) : 0;
    results.push({ text: cleaned, confidence });
  }

  return results;
}

export function deduplicateStripLines(lines: readonly RecognizedLine[]): RecognizedLine[] {
  const sorted = [...lines].sort((a, b) => b.confidence - a.confidence || b.text.length - a.text.length);
  const kept: RecognizedLine[] = [];

  for (const item of sorted) {
    if (!item.text.trim()) continue;
    let isDup = false;
    const areaA = Math.max(1, (item.x1 - item.x0) * (item.y1 - item.y0));
    const midYA = (item.y0 + item.y1) / 2;

    for (const existing of kept) {
      const ix0 = Math.max(item.x0, existing.x0);
      const iy0 = Math.max(item.y0, existing.y0);
      const ix1 = Math.min(item.x1, existing.x1);
      const iy1 = Math.min(item.y1, existing.y1);
      if (ix1 <= ix0 || iy1 <= iy0) continue;

      const inter = (ix1 - ix0) * (iy1 - iy0);
      const areaB = Math.max(1, (existing.x1 - existing.x0) * (existing.y1 - existing.y0));
      const iou = inter / (areaA + areaB - inter);
      const containment = inter / Math.min(areaA, areaB);
      const midYB = (existing.y0 + existing.y1) / 2;
      const minH = Math.max(6, Math.min(item.y1 - item.y0, existing.y1 - existing.y0));

      if (iou > 0.45 || (containment > 0.72 && Math.abs(midYA - midYB) <= minH * 0.55)) {
        isDup = true;
        break;
      }
    }

    if (!isDup) {
      kept.push(item);
    }
  }

  return kept;
}

function clusterRows(items: readonly RecognizedLine[]): RecognizedLine[][] {
  if (items.length === 0) return [];
  const heights = items.map((item) => Math.max(6, item.y1 - item.y0)).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 18;

  const sorted = [...items].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0);
  const rows: RecognizedLine[][] = [];

  for (const item of sorted) {
    const itemH = Math.max(6, item.y1 - item.y0);
    const itemMidY = (item.y0 + item.y1) / 2;
    let bestRowIdx = -1;
    let bestScore = -1;

    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 5); i -= 1) {
      const row = rows[i];
      const refY = row.reduce((sum, r) => sum + (r.y0 + r.y1) / 2, 0) / row.length;
      const refH = row.reduce((sum, r) => sum + Math.max(6, r.y1 - r.y0), 0) / row.length;
      const rowTop = Math.min(...row.map((r) => r.y0));
      const rowBottom = Math.max(...row.map((r) => r.y1));

      const overlap = Math.max(0, Math.min(item.y1, rowBottom) - Math.max(item.y0, rowTop));
      const minH = Math.max(6, Math.min(itemH, refH));
      const overlapRatio = overlap / minH;
      const dynamicTol = Math.max(8, Math.min(54, Math.max(refH, itemH, medianH) * 0.52));
      const yDist = Math.abs(itemMidY - refY);

      if (overlapRatio >= 0.42 || yDist <= dynamicTol) {
        const matchScore = overlapRatio * 2 - yDist / Math.max(1, dynamicTol);
        if (matchScore > bestScore) {
          bestScore = matchScore;
          bestRowIdx = i;
        }
      }
    }

    if (bestRowIdx >= 0) {
      rows[bestRowIdx].push(item);
    } else {
      rows.push([item]);
    }
  }

  for (const row of rows) {
    row.sort((a, b) => a.x0 - b.x0);
  }
  rows.sort((a, b) => {
    const ay = a.reduce((sum, r) => sum + (r.y0 + r.y1) / 2, 0) / a.length;
    const by = b.reduce((sum, r) => sum + (r.y0 + r.y1) / 2, 0) / b.length;
    return ay - by;
  });

  return rows;
}

function joinRowSegments(row: readonly RecognizedLine[], preserveColumnGaps: boolean): string {
  const clean = row.filter((seg) => seg.text.trim().length > 0);
  if (clean.length === 0) return '';
  if (!preserveColumnGaps || clean.length === 1) {
    return clean.map((seg) => seg.text.trim()).join(' ');
  }

  let out = clean[0].text.trim();
  for (let i = 1; i < clean.length; i += 1) {
    const prev = clean[i - 1];
    const curr = clean[i];
    const avgH = Math.max(8, (prev.y1 - prev.y0 + (curr.y1 - curr.y0)) / 2);
    const gap = curr.x0 - prev.x1;
    out += gap > avgH * 2.4 ? '   ' : ' ';
    out += curr.text.trim();
  }
  return out;
}

export function reconstructReceiptRows(items: readonly RecognizedLine[]): string {
  const rows = clusterRows(items);
  return rows
    .map((row) => joinRowSegments(row, false))
    .filter(Boolean)
    .join('\n');
}

function looksLikeNumericOrPriceColumn(items: readonly RecognizedLine[]): boolean {
  if (items.length === 0) return false;
  let numericHeavy = 0;
  for (const item of items) {
    const t = item.text.trim();
    const digits = (t.match(/\d/g) ?? []).length;
    const letters = (t.match(/\p{L}/gu) ?? []).length;
    if (digits >= 2 && digits >= letters) {
      numericHeavy += 1;
    }
  }
  return numericHeavy / items.length >= 0.45;
}

function looksLikeFinancialOrTableDocument(items: readonly RecognizedLine[]): boolean {
  let tableHeaderHits = 0;
  for (const item of items) {
    const t = item.text.trim();
    if (
      /\b(?:article\s*id|article\s*name|quantity|qty|unit\s*price|price|total|subtotal|vat\s*code|invoice|receipt|tender\s*total|number\s*of\s*items|amount\s*due)\b/i.test(
        t
      )
    ) {
      tableHeaderHits += 1;
      if (tableHeaderHits >= 2) return true;
    }
  }
  return false;
}

export function reconstructDocumentLines(items: readonly RecognizedLine[], imgW: number): string {
  if (items.length === 0) return '';

  const splitX = imgW * 0.5;
  const gutterHalf = imgW * 0.025;
  const leftItems: RecognizedLine[] = [];
  const rightItems: RecognizedLine[] = [];
  let crossingCount = 0;

  for (const item of items) {
    if (item.x1 <= splitX - gutterHalf) {
      leftItems.push(item);
    } else if (item.x0 >= splitX + gutterHalf) {
      rightItems.push(item);
    } else {
      crossingCount += 1;
    }
  }

  const avgRightLen =
    rightItems.length > 0
      ? rightItems.reduce((sum, i) => sum + i.text.trim().length, 0) / rightItems.length
      : 0;

  const isTwoColumnProse =
    items.length >= 20 &&
    leftItems.length >= 8 &&
    rightItems.length >= 8 &&
    crossingCount / items.length < 0.16 &&
    avgRightLen >= 18 &&
    !looksLikeNumericOrPriceColumn(rightItems) &&
    !looksLikeFinancialOrTableDocument(items);

  if (isTwoColumnProse) {
    const leftTop = Math.min(...leftItems.map((i) => i.y0));
    const rightTop = Math.min(...rightItems.map((i) => i.y0));
    const headerItems = items.filter((i) => i.y1 < Math.min(leftTop, rightTop) + 4);
    const bodyLeft = leftItems.filter((i) => !headerItems.includes(i));
    const bodyRight = rightItems.filter((i) => !headerItems.includes(i));
    const sections = [
      reconstructReceiptRows(headerItems),
      reconstructReceiptRows(bodyLeft),
      reconstructReceiptRows(bodyRight),
    ].filter(Boolean);
    return sections.join('\n\n');
  }

  const rows = clusterRows(items);
  const heights = items.map((i) => Math.max(6, i.y1 - i.y0)).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 18;
  const outLines: string[] = [];
  let prevBottom: number | null = null;

  for (const row of rows) {
    const top = Math.min(...row.map((r) => r.y0));
    const bottom = Math.max(...row.map((r) => r.y1));
    if (prevBottom !== null && top - prevBottom > medianH * 1.45 && outLines.length > 0) {
      outLines.push('');
    }
    const lineText = joinRowSegments(row, true);
    if (lineText) {
      outLines.push(lineText);
      prevBottom = bottom;
    }
  }

  return outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function toNormalizedOcrTextBoxes(
  items: readonly RecognizedLine[],
  imgW: number,
  imgH: number
): NormalizedTextBox[] {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const boxes: NormalizedTextBox[] = [];

  for (const item of items) {
    const text = item.text.trim();
    if (!text || item.confidence < 25) continue;
    const nx = Math.max(0, Math.min(1, item.x0 / safeW));
    const ny = Math.max(0, Math.min(1, item.y0 / safeH));
    const nw = Math.max(0.005, Math.min(1 - nx, (item.x1 - item.x0) / safeW));
    const nh = Math.max(0.008, Math.min(0.14, (item.y1 - item.y0) / safeH));
    boxes.push({
      text,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      midY: ny + nh / 2,
    });
  }

  boxes.sort((a, b) => a.y - b.y || a.x - b.x);
  return boxes;
}
