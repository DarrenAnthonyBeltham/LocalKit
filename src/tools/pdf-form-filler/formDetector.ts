import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from 'pdf-lib';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from 'pdfjs-dist';
import {
  applyAdaptiveEnhance,
  isPageMostlyUniformWhite,
  releaseOcrWorker,
  runCanvasOcrTextBoxes,
} from '../../lib/ocr-engine';
import { classifyFormFieldSemantic } from '../../lib/document-classifier';
import type { DetectedFormField, FieldValueMap } from './types';

type PdfJsModule = typeof import('pdfjs-dist');

interface RawAnnotation {
  id?: string;
  subtype?: string;
  fieldName?: string;
  fieldType?: string;
  fieldFlags?: number;
  alternativeText?: string;
  rect?: number[];
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
  multiLine?: boolean;
  readOnly?: boolean;
  buttonValue?: string;
  fieldValue?: unknown;
  options?: Array<{ exportValue?: string; displayValue?: string }>;
}

interface TextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  midY: number;
}

interface AcroMeta {
  kind: 'text' | 'textarea' | 'checkbox' | 'radio' | 'select';
  options?: string[];
  initialValue?: string | boolean;
}

let pdfJsPromise: Promise<PdfJsModule> | null = null;
const docCache = new Map<
  string,
  { task: PDFDocumentLoadingTask; promise: Promise<PDFDocumentProxy> }
>();

async function loadPdfJs(): Promise<PdfJsModule> {
  if (typeof window === 'undefined') {
    throw new Error('PDF rendering is only available in the browser.');
  }
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      return pdfjs;
    });
  }
  return pdfJsPromise;
}

async function getPdfDocument(docKey: string, pdfBytes: Uint8Array): Promise<PDFDocumentProxy> {
  const cached = docCache.get(docKey);
  if (cached) {
    return cached.promise;
  }

  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: pdfBytes.slice() });
  const promise = task.promise.catch((err) => {
    docCache.delete(docKey);
    throw err;
  });

  docCache.set(docKey, { task, promise });
  return promise;
}

export async function releaseDetectorDocuments(): Promise<void> {
  const entries = Array.from(docCache.values());
  docCache.clear();
  for (const entry of entries) {
    try {
      await entry.task.destroy();
    } catch {}
  }
  await releaseOcrWorker();
}

export async function renderPageToCanvas(
  docKey: string,
  pdfBytes: Uint8Array,
  pageIndex: number,
  scale: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal
): Promise<{ widthPt: number; heightPt: number; rotation: number }> {
  const doc = await getPdfDocument(docKey, pdfBytes);
  if (signal.aborted) {
    return { widthPt: 0, heightPt: 0, rotation: 0 };
  }

  const page = await doc.getPage(pageIndex + 1);
  if (signal.aborted) {
    return { widthPt: 0, heightPt: 0, rotation: 0 };
  }

  const baseViewport = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const renderTask: RenderTask = page.render({
    canvas,
    viewport,
  });

  const handleAbort = () => {
    renderTask.cancel();
  };
  signal.addEventListener('abort', handleAbort, { once: true });

  try {
    await renderTask.promise;
  } catch (err) {
    if (
      signal.aborted ||
      (err instanceof Error && err.name === 'RenderingCancelledException')
    ) {
      return { widthPt: 0, heightPt: 0, rotation: 0 };
    }
    throw err;
  } finally {
    signal.removeEventListener('abort', handleAbort);
    page.cleanup();
  }

  return {
    widthPt: baseViewport.width,
    heightPt: baseViewport.height,
    rotation: page.rotate,
  };
}

function humanizeFieldName(raw: string): string {
  const cleaned = raw
    .replace(/\[.*?\]/g, '')
    .split('.')
    .pop() ?? raw;
  const spaced = cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Form Field';
  return spaced
    .split(' ')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

function clampNorm(val: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, val));
}

function computeIoU(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): number {
  const ax2 = a.x + a.w;
  const ay2 = a.y + a.h;
  const bx2 = b.x + b.w;
  const by2 = b.y + b.h;
  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function buildAcroMetaMap(pdfLibDoc: PDFDocument): Map<string, AcroMeta> {
  const metaMap = new Map<string, AcroMeta>();
  try {
    const form = pdfLibDoc.getForm();
    for (const field of form.getFields()) {
      const name = field.getName();
      if (field instanceof PDFTextField) {
        metaMap.set(name, {
          kind: field.isMultiline() ? 'textarea' : 'text',
          initialValue: field.getText() ?? '',
        });
      } else if (field instanceof PDFCheckBox) {
        metaMap.set(name, {
          kind: 'checkbox',
          initialValue: field.isChecked(),
        });
      } else if (field instanceof PDFRadioGroup) {
        metaMap.set(name, {
          kind: 'radio',
          options: field.getOptions(),
          initialValue: field.getSelected() ?? '',
        });
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        metaMap.set(name, {
          kind: 'select',
          options: field.getOptions(),
          initialValue: field.getSelected()[0] ?? '',
        });
      }
    }
  } catch {}
  return metaMap;
}

function isDarkPixel(data: Uint8ClampedArray, idx: number): boolean {
  const alpha = data[idx + 3];
  if (alpha < 70) return false;
  const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
  return lum < 192;
}

function buildDarkPixelGrid(canvas: HTMLCanvasElement): Uint8Array | null {
  const width = canvas.width;
  const height = canvas.height;
  if (width < 40 || height < 40) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, width, height).data;
  const grid = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    if (isDarkPixel(data, i * 4)) {
      grid[i] = 1;
    }
  }
  return grid;
}

function clusterAxisLines(rawCoords: number[], minGap: number): number[] {
  if (rawCoords.length === 0) return [];
  const sorted = [...rawCoords].sort((a, b) => a - b);
  const clusters: number[] = [];
  let sum = sorted[0];
  let count = 1;
  let last = sorted[0];

  for (let i = 1; i < sorted.length; i += 1) {
    const val = sorted[i];
    if (val - last <= minGap) {
      sum += val;
      count += 1;
      last = val;
    } else {
      clusters.push(Math.round(sum / count));
      sum = val;
      count = 1;
      last = val;
    }
  }
  clusters.push(Math.round(sum / count));
  return clusters;
}

function hasHorizontalBorderSegment(
  grid: Uint8Array,
  width: number,
  height: number,
  x1: number,
  x2: number,
  y: number
): boolean {
  const span = x2 - x1;
  if (span < 16) return false;
  let hits = 0;
  const yMin = Math.max(0, y - 3);
  const yMax = Math.min(height - 1, y + 3);
  for (let x = x1 + 2; x <= x2 - 2; x += 1) {
    let found = false;
    for (let cy = yMin; cy <= yMax; cy += 1) {
      if (grid[cy * width + x] === 1) {
        found = true;
        break;
      }
    }
    if (found) hits += 1;
  }
  return hits / Math.max(1, span - 3) >= 0.65;
}

function hasVerticalBorderSegment(
  grid: Uint8Array,
  width: number,
  y1: number,
  y2: number,
  x: number
): boolean {
  const span = y2 - y1;
  if (span < 12) return false;
  let hits = 0;
  const xMin = Math.max(0, x - 3);
  const xMax = Math.min(width - 1, x + 3);
  for (let y = y1 + 2; y <= y2 - 2; y += 1) {
    let found = false;
    for (let cx = xMin; cx <= xMax; cx += 1) {
      if (grid[y * width + cx] === 1) {
        found = true;
        break;
      }
    }
    if (found) hits += 1;
  }
  return hits / Math.max(1, span - 3) >= 0.65;
}

const PHOTO_LABEL_PATTERN =
  /photo|picture|portrait|headshot|passport|3\s*[x×]\s*4|4\s*[x×]\s*6|2\s*[x×]\s*2/i;

function detectTableCellsAndBoxes(
  grid: Uint8Array,
  width: number,
  height: number,
  textBoxes: TextBox[],
  pageIndex: number
): DetectedFormField[] {
  const hCandidates: number[] = [];
  const minHRun = Math.max(42, Math.floor(width * 0.06));
  for (let y = 1; y < height - 1; y += 1) {
    let run = 0;
    let gap = 0;
    let maxRun = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      if (grid[rowOffset + x] === 1) {
        run += 1 + gap;
        gap = 0;
        if (run > maxRun) maxRun = run;
      } else if (run > 0 && gap === 0) {
        gap = 1;
      } else {
        run = 0;
        gap = 0;
      }
    }
    if (maxRun >= minHRun) {
      hCandidates.push(y);
    }
  }

  const vCandidates: number[] = [];
  const minVRun = Math.max(22, Math.floor(height * 0.02));
  for (let x = 1; x < width - 1; x += 1) {
    let run = 0;
    let gap = 0;
    let maxRun = 0;
    for (let y = 0; y < height; y += 1) {
      if (grid[y * width + x] === 1) {
        run += 1 + gap;
        gap = 0;
        if (run > maxRun) maxRun = run;
      } else if (run > 0 && gap === 0) {
        gap = 1;
      } else {
        run = 0;
        gap = 0;
      }
    }
    if (maxRun >= minVRun) {
      vCandidates.push(x);
    }
  }

  const yLines = clusterAxisLines(hCandidates, 3);
  const xLines = clusterAxisLines(vCandidates, 3);
  if (yLines.length < 2 || xLines.length < 2) return [];

  const cells: DetectedFormField[] = [];
  let cellIdx = 0;

  for (let r = 0; r < yLines.length - 1; r += 1) {
    const y1 = yLines[r];

    for (let c = 0; c < xLines.length - 1; c += 1) {
      const x1 = xLines[c];

      let x2 = -1;
      for (let c2 = c + 1; c2 < xLines.length; c2 += 1) {
        const candX = xLines[c2];
        const candW = candX - x1;
        if (candW < 22) continue;
        if (candW > width * 0.92) break;
        if (
          hasHorizontalBorderSegment(grid, width, height, x1, candX, y1) &&
          hasVerticalBorderSegment(grid, width, y1, Math.min(height - 1, y1 + 24), candX)
        ) {
          x2 = candX;
          break;
        }
      }
      if (x2 < 0) continue;

      let y2 = -1;
      for (let r2 = r + 1; r2 < yLines.length; r2 += 1) {
        const candY = yLines[r2];
        const candH = candY - y1;
        if (candH < 14) continue;
        if (candH > height * 0.42) break;
        if (
          hasVerticalBorderSegment(grid, width, y1, candY, x1) &&
          hasHorizontalBorderSegment(grid, width, height, x1, x2, candY)
        ) {
          y2 = candY;
          break;
        }
      }
      if (y2 < 0) continue;

      const cellW = x2 - x1;
      const cellH = y2 - y1;

      if (!hasVerticalBorderSegment(grid, width, y1, y2, x2)) {
        continue;
      }

      const nx = x1 / width;
      const ny = y1 / height;
      const nw = cellW / width;
      const nh = cellH / height;

      const textsInside = textBoxes.filter((tb) => {
        const cx = tb.x + tb.w / 2;
        const cy = tb.midY;
        return cx > nx + 0.002 && cx < nx + nw - 0.002 && cy > ny + 0.002 && cy < ny + nh - 0.002;
      });

      if (textsInside.length > 0) {
        const insideStr = textsInside
          .map((tb) => tb.text.trim())
          .filter(Boolean)
          .join(' ');
        if (
          insideStr.length <= 42 &&
          cellW >= 44 &&
          cellH >= 52 &&
          PHOTO_LABEL_PATTERN.test(insideStr)
        ) {
          cellIdx += 1;
          cells.push({
            id: `flat-photo-${pageIndex}-${cellIdx}-${crypto.randomUUID().slice(0, 5)}`,
            pageIndex,
            kind: 'image',
            source: 'detected',
            label: insideStr || 'Photo Box',
            x: clampNorm(nx + 2 / width),
            y: clampNorm(ny + 2 / height),
            w: clampNorm(nw - 4 / width, 0.04, 1),
            h: clampNorm(nh - 4 / height, 0.04, 1),
            imageFit: 'cover',
          });
        }
        continue;
      }

      let interiorDark = 0;
      let interiorTotal = 0;
      const pad = 4;
      for (let py = y1 + pad; py <= y2 - pad; py += 2) {
        const rowOff = py * width;
        for (let px = x1 + pad; px <= x2 - pad; px += 2) {
          interiorTotal += 1;
          if (grid[rowOff + px] === 1) {
            interiorDark += 1;
          }
        }
      }
      if (interiorTotal === 0 || interiorDark / interiorTotal > 0.05) continue;

      const colHeaders = textBoxes
        .filter((tb) => {
          const cx = tb.x + tb.w / 2;
          return (
            cx >= nx - 0.008 &&
            cx <= nx + nw + 0.008 &&
            tb.y < ny &&
            ny - tb.y <= 0.22
          );
        })
        .sort((a, b) => b.y - a.y);

      let headerLabel = '';
      if (colHeaders.length > 0) {
        const topY = colHeaders[0].y;
        headerLabel = colHeaders
          .filter((tb) => Math.abs(tb.y - topY) <= 0.03)
          .sort((a, b) => a.x - b.x)
          .map((tb) => tb.text.trim())
          .filter(Boolean)
          .join(' ')
          .slice(0, 32);
      }

      const rowPrefix = textBoxes
        .filter(
          (tb) =>
            tb.x + tb.w <= nx + 0.01 &&
            tb.midY >= ny - 0.005 &&
            tb.midY <= ny + nh + 0.005
        )
        .sort((a, b) => a.x - b.x)
        .slice(0, 2)
        .map((tb) => tb.text.trim())
        .filter(Boolean)
        .join(' ')
        .slice(0, 20);

      cellIdx += 1;
      const label = headerLabel
        ? rowPrefix
          ? `${rowPrefix} • ${headerLabel}`
          : headerLabel
        : rowPrefix
          ? `${rowPrefix} Cell ${cellIdx}`
          : `Table Cell ${cellIdx}`;

      const padX = Math.min(3 / width, nw * 0.06);
      const padY = Math.min(2 / height, nh * 0.08);
      const isMultiline = cellH >= 22 || cellW >= 75;

      cells.push({
        id: `flat-cell-${pageIndex}-${cellIdx}-${crypto.randomUUID().slice(0, 5)}`,
        pageIndex,
        kind: isMultiline ? 'textarea' : 'text',
        source: 'detected',
        label,
        x: clampNorm(nx + padX),
        y: clampNorm(ny + padY),
        w: clampNorm(nw - padX * 2, 0.015, 1),
        h: clampNorm(nh - padY * 2, 0.012, 1),
        fontSize: 10.5,
        autoFit: true,
        textAlign: 'left',
      });
    }
  }

  return cells;
}

function detectPhotoBoxesFromLabels(
  grid: Uint8Array,
  width: number,
  height: number,
  textBoxes: TextBox[],
  pageIndex: number
): DetectedFormField[] {
  const candidates = textBoxes.filter((tb) => PHOTO_LABEL_PATTERN.test(tb.text.trim()));
  if (candidates.length === 0) return [];

  const fields: DetectedFormField[] = [];
  const usedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  for (const seed of candidates) {
    const cluster = textBoxes.filter(
      (tb) =>
        Math.abs(tb.midY - seed.midY) <= 0.045 &&
        Math.abs(tb.x + tb.w / 2 - (seed.x + seed.w / 2)) <= 0.09 &&
        tb.text.trim().length <= 28
    );

    const clusterText = cluster
      .map((t) => t.text.trim())
      .filter(Boolean)
      .join(' ');
    if (!clusterText || clusterText.length > 42 || !PHOTO_LABEL_PATTERN.test(clusterText)) {
      continue;
    }

    const minPxX = Math.max(4, Math.floor(Math.min(...cluster.map((t) => t.x)) * width));
    const maxPxX = Math.min(
      width - 5,
      Math.ceil(Math.max(...cluster.map((t) => t.x + t.w)) * width)
    );
    const minPxY = Math.max(4, Math.floor(Math.min(...cluster.map((t) => t.y)) * height));
    const maxPxY = Math.min(
      height - 5,
      Math.ceil(Math.max(...cluster.map((t) => t.y + t.h)) * height)
    );

    const midY = Math.round((minPxY + maxPxY) / 2);

    let leftX = -1;
    const minSearchX = Math.max(2, minPxX - Math.floor(width * 0.28));
    for (let x = minPxX - 4; x >= minSearchX; x -= 1) {
      if (hasVerticalBorderSegment(grid, width, Math.max(2, midY - 22), Math.min(height - 3, midY + 22), x)) {
        leftX = x;
        break;
      }
    }
    if (leftX < 0) continue;

    let rightX = -1;
    const maxSearchX = Math.min(width - 3, maxPxX + Math.floor(width * 0.28));
    for (let x = maxPxX + 4; x <= maxSearchX; x += 1) {
      if (hasVerticalBorderSegment(grid, width, Math.max(2, midY - 22), Math.min(height - 3, midY + 22), x)) {
        rightX = x;
        break;
      }
    }
    if (rightX < 0 || rightX - leftX < 44) continue;

    const boxMidX = Math.round((leftX + rightX) / 2);

    let topY = -1;
    const minSearchY = Math.max(2, minPxY - Math.floor(height * 0.3));
    for (let y = minPxY - 4; y >= minSearchY; y -= 1) {
      if (hasHorizontalBorderSegment(grid, width, height, Math.max(leftX, boxMidX - 18), Math.min(rightX, boxMidX + 18), y)) {
        topY = y;
        break;
      }
    }
    if (topY < 0) continue;

    let bottomY = -1;
    const maxSearchY = Math.min(height - 3, maxPxY + Math.floor(height * 0.3));
    for (let y = maxPxY + 4; y <= maxSearchY; y += 1) {
      if (hasHorizontalBorderSegment(grid, width, height, Math.max(leftX, boxMidX - 18), Math.min(rightX, boxMidX + 18), y)) {
        bottomY = y;
        break;
      }
    }
    if (bottomY < 0 || bottomY - topY < 52) continue;

    if (
      !hasHorizontalBorderSegment(grid, width, height, leftX, rightX, topY) ||
      !hasHorizontalBorderSegment(grid, width, height, leftX, rightX, bottomY) ||
      !hasVerticalBorderSegment(grid, width, topY, bottomY, leftX) ||
      !hasVerticalBorderSegment(grid, width, topY, bottomY, rightX)
    ) {
      continue;
    }

    const alreadyAdded = usedBoxes.some(
      (b) =>
        Math.abs(b.x1 - leftX) < 12 &&
        Math.abs(b.y1 - topY) < 12 &&
        Math.abs(b.x2 - rightX) < 12 &&
        Math.abs(b.y2 - bottomY) < 12
    );
    if (alreadyAdded) continue;
    usedBoxes.push({ x1: leftX, y1: topY, x2: rightX, y2: bottomY });

    fields.push({
      id: `flat-photo-lbl-${pageIndex}-${fields.length + 1}-${crypto.randomUUID().slice(0, 5)}`,
      pageIndex,
      kind: 'image',
      source: 'detected',
      label: clusterText || 'Photo Box',
      x: clampNorm((leftX + 2) / width),
      y: clampNorm((topY + 2) / height),
      w: clampNorm((rightX - leftX - 4) / width, 0.04, 0.9),
      h: clampNorm((bottomY - topY - 4) / height, 0.04, 0.9),
      imageFit: 'cover',
    });
  }

  return fields;
}

function detectHorizontalRowBandFields(
  grid: Uint8Array,
  width: number,
  height: number,
  textBoxes: TextBox[],
  pageIndex: number
): DetectedFormField[] {
  const wideHCandidates: number[] = [];
  const minWideRun = Math.floor(width * 0.48);

  for (let y = 1; y < height - 1; y += 1) {
    let run = 0;
    let gap = 0;
    let maxRun = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      if (grid[rowOffset + x] === 1) {
        run += 1 + gap;
        gap = 0;
        if (run > maxRun) maxRun = run;
      } else if (run > 0 && gap === 0) {
        gap = 1;
      } else {
        run = 0;
        gap = 0;
      }
    }
    if (maxRun >= minWideRun) {
      wideHCandidates.push(y);
    }
  }

  const rowLines = clusterAxisLines(wideHCandidates, 3);
  if (rowLines.length < 2) return [];

  const fields: DetectedFormField[] = [];
  let rowFieldIdx = 0;

  for (let r = 0; r < rowLines.length - 1; r += 1) {
    const y1 = rowLines[r];
    const y2 = rowLines[r + 1];
    const bandH = y2 - y1;
    if (bandH < 18 || bandH > height * 0.4) continue;

    const ny1 = y1 / height;
    const ny2 = y2 / height;
    const nh = bandH / height;

    const bandTexts = textBoxes.filter(
      (tb) => tb.midY > ny1 + 0.002 && tb.midY < ny2 - 0.002
    );
    if (bandTexts.length === 0) continue;

    const leftTexts = bandTexts.filter((tb) => tb.x < 0.48);
    const rightTexts = bandTexts.filter((tb) => tb.x >= 0.48);

    const groups: Array<{ items: TextBox[]; minX: number; maxX: number }> = [];
    if (leftTexts.length > 0 && rightTexts.length > 0) {
      groups.push({ items: leftTexts, minX: 0.04, maxX: 0.49 });
      groups.push({ items: rightTexts, minX: 0.51, maxX: 0.95 });
    } else if (leftTexts.length > 0) {
      const startX = Math.max(0.03, Math.min(...leftTexts.map((t) => t.x)));
      groups.push({ items: leftTexts, minX: startX, maxX: 0.95 });
    } else if (rightTexts.length > 0) {
      const startX = Math.max(0.48, Math.min(...rightTexts.map((t) => t.x)));
      groups.push({ items: rightTexts, minX: startX, maxX: 0.95 });
    }

    for (const grp of groups) {
      const labelText = grp.items
        .slice(0, 3)
        .map((t) => t.text.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s*:\s*/g, ': ')
        .slice(0, 48);

      const maxLabelRight = Math.max(...grp.items.map((t) => t.x + t.w));
      const maxLabelBottom = Math.max(...grp.items.map((t) => t.y + t.h));
      const minLabelX = Math.min(...grp.items.map((t) => t.x));
      const remainingBelow = ny2 - maxLabelBottom;
      const remainingRight = grp.maxX - maxLabelRight;

      if (remainingBelow >= 0.017) {
        rowFieldIdx += 1;
        const fieldH = clampNorm(remainingBelow - 0.004, 0.016, nh - 0.006);
        const isMultiline = fieldH >= 0.03;
        fields.push({
          id: `flat-band-${pageIndex}-${rowFieldIdx}-${crypto.randomUUID().slice(0, 5)}`,
          pageIndex,
          kind: isMultiline ? 'textarea' : 'text',
          source: 'detected',
          label: labelText || `Row Field ${rowFieldIdx}`,
          x: clampNorm(minLabelX),
          y: clampNorm(maxLabelBottom + 0.002),
          w: clampNorm(grp.maxX - minLabelX, 0.12, 0.92),
          h: fieldH,
          fontSize: 10,
          autoFit: true,
          textAlign: 'left',
        });
      } else if (remainingRight >= 0.14 && grp.items.some((t) => /:\s*$/.test(t.text.trim()))) {
        rowFieldIdx += 1;
        const topLabelY = Math.min(...grp.items.map((t) => t.y));
        fields.push({
          id: `flat-band-${pageIndex}-${rowFieldIdx}-${crypto.randomUUID().slice(0, 5)}`,
          pageIndex,
          kind: nh >= 0.032 ? 'textarea' : 'text',
          source: 'detected',
          label: labelText || `Row Field ${rowFieldIdx}`,
          x: clampNorm(maxLabelRight + 0.01),
          y: clampNorm(Math.max(ny1 + 0.002, topLabelY - 0.002)),
          w: clampNorm(remainingRight - 0.015, 0.1, 0.85),
          h: clampNorm(nh - 0.006, 0.02, 0.08),
          fontSize: 10,
          autoFit: true,
          textAlign: 'left',
        });
      }
    }
  }

  return fields;
}

function detectCanvasCheckboxes(
  grid: Uint8Array,
  width: number,
  height: number,
  textBoxes: TextBox[]
): DetectedFormField[] {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const candidates: Array<{ x: number; y: number; w: number; h: number }> = [];

  for (let startY = 0; startY < height; startY += 1) {
    for (let startX = 0; startX < width; startX += 1) {
      const startIdx = startY * width + startX;
      if (grid[startIdx] === 0 || visited[startIdx] === 1) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;

      let minX = startX;
      let maxX = startX;
      let minY = startY;
      let maxY = startY;
      let count = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % width;
        const cy = (idx - cx) / width;
        count += 1;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [idx - 1, idx + 1, idx - width, idx + width];
        for (const nIdx of neighbors) {
          if (nIdx < 0 || nIdx >= width * height) continue;
          const nx = nIdx % width;
          if (Math.abs(nx - cx) > 1) continue;
          if (grid[nIdx] === 1 && visited[nIdx] === 0) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 11 || bw > 34 || bh < 11 || bh > 34) continue;
      const aspect = bw / bh;
      if (aspect < 0.78 || aspect > 1.28) continue;

      const area = bw * bh;
      if (count < area * 0.14 || count > area * 0.65) continue;

      let interiorDark = 0;
      let interiorTotal = 0;
      const insetX = Math.max(2, Math.floor(bw * 0.25));
      const insetY = Math.max(2, Math.floor(bh * 0.25));
      for (let iy = minY + insetY; iy <= maxY - insetY; iy += 1) {
        for (let ix = minX + insetX; ix <= maxX - insetX; ix += 1) {
          interiorTotal += 1;
          if (grid[iy * width + ix] === 1) {
            interiorDark += 1;
          }
        }
      }
      if (interiorTotal === 0 || interiorDark / interiorTotal > 0.18) continue;

      let borderHits = 0;
      for (let bx = minX; bx <= maxX; bx += 1) {
        if (grid[minY * width + bx] === 1 || grid[(minY + 1) * width + bx] === 1) {
          borderHits += 1;
        }
        if (grid[maxY * width + bx] === 1 || grid[(maxY - 1) * width + bx] === 1) {
          borderHits += 1;
        }
      }
      for (let by = minY; by <= maxY; by += 1) {
        if (grid[by * width + minX] === 1 || grid[by * width + minX + 1] === 1) {
          borderHits += 1;
        }
        if (grid[by * width + maxX] === 1 || grid[by * width + maxX - 1] === 1) {
          borderHits += 1;
        }
      }
      if (borderHits < (bw + bh) * 1.35) continue;

      candidates.push({ x: minX, y: minY, w: bw, h: bh });
    }
  }

  return candidates.map((box, index) => {
    const nx = box.x / width;
    const ny = box.y / height;
    const nw = box.w / width;
    const nh = box.h / height;
    const midY = ny + nh / 2;

    const rightLabels = textBoxes
      .filter(
        (tb) =>
          tb.x >= nx + nw * 0.5 &&
          tb.x <= nx + nw + 0.22 &&
          Math.abs(tb.midY - midY) <= Math.max(0.018, nh * 1.2)
      )
      .sort((a, b) => a.x - b.x);

    const nearbyText = rightLabels
      .slice(0, 3)
      .map((item) => item.text.trim())
      .filter(Boolean)
      .join(' ')
      .slice(0, 48);

    return {
      id: `flat-cb-${index}-${crypto.randomUUID().slice(0, 6)}`,
      pageIndex: 0,
      kind: 'checkbox',
      source: 'detected',
      label: nearbyText || `Checkbox ${index + 1}`,
      x: clampNorm(nx),
      y: clampNorm(ny),
      w: clampNorm(nw, 0.014, 0.06),
      h: clampNorm(nh, 0.014, 0.06),
    };
  });
}

export async function detectFlatFieldsOnPage(
  page: PDFPageProxy,
  pageIndex: number,
  existingBoxes: Array<{ x: number; y: number; w: number; h: number }> = []
): Promise<DetectedFormField[]> {
  const scale = 1.5;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  try {
    const renderTask = page.render({ canvas, viewport });
    await renderTask.promise;

    const textContent = await page.getTextContent();
    const textBoxes: TextBox[] = [];
    const results: DetectedFormField[] = [];

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
      const str = rawItem.str;
      if (!str.trim()) continue;
      const tx = rawItem.transform;
      if (!Array.isArray(tx) || tx.length < 6) continue;

      const [vx, vy] = viewport.convertToViewportPoint(tx[4], tx[5]);
      const vw = Math.max(6, (rawItem.width ?? 20) * scale);
      const vh = Math.max(10, Math.abs(tx[3] || tx[0] || 11) * scale);

      const nx = clampNorm(vx / viewport.width);
      const ny = clampNorm((vy - vh * 0.85) / viewport.height);
      const nw = clampNorm(vw / viewport.width, 0.005, 1);
      const nh = clampNorm(vh / viewport.height, 0.01, 0.12);

      textBoxes.push({
        text: str,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        midY: ny + nh / 2,
      });
    }

    if (textBoxes.length < 10) {
      const ocrScale = 2.2;
      const ocrViewport = page.getViewport({ scale: ocrScale });
      const ocrCanvas = document.createElement('canvas');
      ocrCanvas.width = Math.max(1, Math.floor(ocrViewport.width));
      ocrCanvas.height = Math.max(1, Math.floor(ocrViewport.height));
      try {
        const ocrCtx = ocrCanvas.getContext('2d', { willReadFrequently: true });
        if (ocrCtx) {
          ocrCtx.fillStyle = '#FFFFFF';
          ocrCtx.fillRect(0, 0, ocrCanvas.width, ocrCanvas.height);
          await page.render({ canvas: ocrCanvas, viewport: ocrViewport }).promise;
          const imgData = ocrCtx.getImageData(0, 0, ocrCanvas.width, ocrCanvas.height);
          if (!isPageMostlyUniformWhite(imgData.data, ocrCanvas.width, ocrCanvas.height)) {
            applyAdaptiveEnhance(imgData.data, ocrCanvas.width, ocrCanvas.height, {
              strokeHeal: 0.2,
            });
            ocrCtx.putImageData(imgData, 0, 0);
          }
          const ocrResult = await runCanvasOcrTextBoxes(ocrCanvas);
          if (ocrResult.boxes.length > textBoxes.length + 2 || textBoxes.length < 4) {
            if (ocrResult.boxes.length > textBoxes.length) {
              textBoxes.length = 0;
              for (const box of ocrResult.boxes) {
                textBoxes.push(box);
              }
            }
          }
        }
      } catch {
      } finally {
        ocrCanvas.width = 0;
        ocrCanvas.height = 0;
      }
    }

    for (const tb of textBoxes) {
      const trimmed = tb.text.trim();

      const inlineCheckMatches = Array.from(
        trimmed.matchAll(/([☐□☑☒⬜]|\[[\s xX✓✔]?\]|\(\s?\))\s*([^☐□☑☒⬜[\]()]{1,28})/g)
      );
      if (inlineCheckMatches.length >= 2) {
        const totalLen = Math.max(1, trimmed.length);
        for (let cIdx = 0; cIdx < inlineCheckMatches.length; cIdx += 1) {
          const match = inlineCheckMatches[cIdx];
          const startIdx = match.index ?? 0;
          const cbX = tb.x + (startIdx / totalLen) * tb.w;
          const optLabel = match[2].trim();
          results.push({
            id: `flat-icb-${pageIndex}-${cIdx}-${crypto.randomUUID().slice(0, 5)}`,
            pageIndex,
            kind: 'checkbox',
            source: 'detected',
            label: optLabel || `Option ${cIdx + 1}`,
            x: clampNorm(cbX),
            y: clampNorm(tb.y),
            w: clampNorm(Math.max(0.018, tb.h * 0.9), 0.015, 0.042),
            h: clampNorm(Math.max(0.018, tb.h), 0.015, 0.042),
          });
        }
        continue;
      }

      if (/^[☐□☑☒⬜]/.test(trimmed) || /^\[\s?[xX✓✔]?\s?\]/.test(trimmed)) {
        const cleanLabel = trimmed.replace(/^[☐□☑☒⬜]|^\[\s?[xX✓✔]?\s?\]/, '').trim();
        results.push({
          id: `flat-ucb-${pageIndex}-${crypto.randomUUID().slice(0, 6)}`,
          pageIndex,
          kind: 'checkbox',
          source: 'detected',
          label: cleanLabel || 'Checkbox',
          x: clampNorm(tb.x),
          y: clampNorm(tb.y),
          w: clampNorm(Math.max(0.02, tb.h * 0.9), 0.016, 0.045),
          h: clampNorm(Math.max(0.02, tb.h), 0.016, 0.045),
        });
        continue;
      }

      if (/(?:_{4,}|\.{5,}|-{5,})/.test(trimmed)) {
        const rawStr = tb.text;
        const totalChars = Math.max(1, rawStr.length);
        const matches = Array.from(rawStr.matchAll(/(?:_{4,}|\.{5,}|-{5,})/g));
        for (let mIdx = 0; mIdx < matches.length; mIdx += 1) {
          const match = matches[mIdx];
          const startIdx = match.index ?? 0;
          const segLen = match[0].length;
          const prevEnd = mIdx > 0 ? (matches[mIdx - 1].index ?? 0) + matches[mIdx - 1][0].length : 0;
          const prefixText = rawStr
            .slice(prevEnd, startIdx)
            .replace(/[:._-]+$/g, '')
            .trim();
          const segX = tb.x + (startIdx / totalChars) * tb.w;
          const segW = Math.max(0.08, (segLen / totalChars) * tb.w);

          const belowLabels = textBoxes
            .filter(
              (other) =>
                other !== tb &&
                other.y >= tb.y + tb.h * 0.4 &&
                other.y <= tb.y + tb.h + 0.05 &&
                other.x + other.w >= segX - 0.03 &&
                other.x <= segX + segW + 0.03
            )
            .map((other) => other.text.trim())
            .join(' ');

          const combinedLabel = `${prefixText} ${belowLabels}`.trim();
          const semantic = classifyFormFieldSemantic(combinedLabel);
          const isSignatureLine = semantic === 'signature';

          if (isSignatureLine) {
            const sigH = Math.max(0.042, tb.h * 2.8);
            results.push({
              id: `flat-sig-${pageIndex}-${mIdx}-${crypto.randomUUID().slice(0, 5)}`,
              pageIndex,
              kind: 'signature',
              source: 'detected',
              label: belowLabels || prefixText || 'Signature',
              x: clampNorm(segX),
              y: clampNorm(tb.y - sigH + tb.h * 0.35),
              w: clampNorm(segW, 0.12, 0.9 - segX),
              h: clampNorm(sigH, 0.035, 0.12),
            });
          } else {
            const lineH = clampNorm(Math.max(0.022, tb.h * 1.25), 0.02, 0.045);
            results.push({
              id: `flat-line-${pageIndex}-${mIdx}-${crypto.randomUUID().slice(0, 5)}`,
              pageIndex,
              kind: 'text',
              source: 'detected',
              label: prefixText || belowLabels || 'Text Line',
              x: clampNorm(segX),
              y: clampNorm(tb.y - lineH + tb.h * 0.45),
              w: clampNorm(segW, 0.08, 0.92 - segX),
              h: lineH,
              fontSize: 10.5,
              autoFit: true,
              textAlign: 'left',
            });
          }
        }
        continue;
      }

      if (/:\s*$/.test(trimmed) && trimmed.length >= 3 && trimmed.length <= 64) {
        const startX = tb.x + tb.w + 0.012;
        if (startX >= 0.84) continue;

        const blockingRight = textBoxes.find(
          (other) =>
            other !== tb &&
            other.x > tb.x + tb.w &&
            Math.abs(other.midY - tb.midY) <= tb.h * 0.85 &&
            other.x - startX < 0.05
        );
        if (blockingRight) continue;

        const nextTextRight = textBoxes
          .filter(
            (other) =>
              other !== tb &&
              other.x > startX + 0.05 &&
              Math.abs(other.midY - tb.midY) <= tb.h * 0.85
          )
          .sort((a, b) => a.x - b.x)[0];

        const maxRight = nextTextRight ? Math.min(0.94, nextTextRight.x - 0.012) : 0.93;
        const fieldW = maxRight - startX;
        if (fieldW < 0.09) continue;

        const cleanColonLabel = trimmed.replace(/\s*:\s*$/, '').trim();
        const colonSemantic = classifyFormFieldSemantic(cleanColonLabel);
        if (colonSemantic === 'signature') {
          results.push({
            id: `flat-sig-colon-${pageIndex}-${crypto.randomUUID().slice(0, 5)}`,
            pageIndex,
            kind: 'signature',
            source: 'detected',
            label: cleanColonLabel,
            x: clampNorm(startX),
            y: clampNorm(tb.y - 0.014),
            w: clampNorm(fieldW, 0.14, 0.5),
            h: clampNorm(Math.max(0.045, tb.h * 2.6), 0.038, 0.11),
          });
          continue;
        }

        results.push({
          id: `flat-txt-${pageIndex}-${crypto.randomUUID().slice(0, 6)}`,
          pageIndex,
          kind: colonSemantic === 'notes' ? 'textarea' : 'text',
          source: 'detected',
          label: cleanColonLabel,
          x: clampNorm(startX),
          y: clampNorm(tb.y - 0.003),
          w: clampNorm(fieldW, 0.09, 0.8),
          h: clampNorm(Math.max(0.024, tb.h * 1.45), 0.022, 0.05),
          fontSize: 10.5,
          autoFit: true,
          textAlign: 'left',
        });
      }
    }

    const pixelGrid = buildDarkPixelGrid(canvas);
    if (pixelGrid) {
      const canvasBoxes = detectCanvasCheckboxes(
        pixelGrid,
        canvas.width,
        canvas.height,
        textBoxes
      );
      for (const cb of canvasBoxes) {
        results.push({
          ...cb,
          pageIndex,
        });
      }

      const photoBoxes = detectPhotoBoxesFromLabels(
        pixelGrid,
        canvas.width,
        canvas.height,
        textBoxes,
        pageIndex
      );
      for (const pb of photoBoxes) {
        results.push(pb);
      }

      const tableCells = detectTableCellsAndBoxes(
        pixelGrid,
        canvas.width,
        canvas.height,
        textBoxes,
        pageIndex
      );
      for (const cell of tableCells) {
        results.push(cell);
      }

      const bandFields = detectHorizontalRowBandFields(
        pixelGrid,
        canvas.width,
        canvas.height,
        textBoxes,
        pageIndex
      );
      for (const bf of bandFields) {
        results.push(bf);
      }
    }

    const deduped: DetectedFormField[] = [];
    for (const candidate of results) {
      const overlapsExisting = existingBoxes.some((box) => computeIoU(candidate, box) > 0.35);
      const overlapsSelf = deduped.some((item) => computeIoU(candidate, item) > 0.35);
      if (!overlapsExisting && !overlapsSelf) {
        deduped.push(candidate);
      }
    }

    return deduped;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function analyzePdfForm(
  docKey: string,
  pdfBytes: Uint8Array
): Promise<{
  pageCount: number;
  fields: DetectedFormField[];
  initialValues: FieldValueMap;
  acroCount: number;
  detectedCount: number;
}> {
  let pdfLibDoc: PDFDocument;
  try {
    pdfLibDoc = await PDFDocument.load(pdfBytes);
  } catch {
    throw new Error('Could not open this PDF. Encrypted or corrupted PDFs cannot be parsed.');
  }

  const acroMetaMap = buildAcroMetaMap(pdfLibDoc);
  const pdfJsDoc = await getPdfDocument(docKey, pdfBytes);
  const pageCount = pdfJsDoc.numPages;

  const fields: DetectedFormField[] = [];
  const initialValues: FieldValueMap = {};
  let acroCount = 0;
  let detectedCount = 0;

  let usedFlatScan = false;
  try {
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
      const page = await pdfJsDoc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 1 });

      try {
        const annotations = (await page.getAnnotations({ intent: 'display' })) as RawAnnotation[];
        const pageAcroFields: DetectedFormField[] = [];

        for (let idx = 0; idx < annotations.length; idx += 1) {
          const ann = annotations[idx];
          if (ann.subtype !== 'Widget' || !ann.rect || ann.rect.length < 4) continue;
          if (ann.pushButton) continue;

          const [vx1, vy1] = viewport.convertToViewportPoint(ann.rect[0], ann.rect[1]);
          const [vx2, vy2] = viewport.convertToViewportPoint(ann.rect[2], ann.rect[3]);
          const left = Math.min(vx1, vx2);
          const right = Math.max(vx1, vx2);
          const top = Math.min(vy1, vy2);
          const bottom = Math.max(vy1, vy2);

          const nx = clampNorm(left / viewport.width);
          const ny = clampNorm(top / viewport.height);
          const nw = clampNorm((right - left) / viewport.width, 0.012, 1 - nx);
          const nh = clampNorm((bottom - top) / viewport.height, 0.012, 1 - ny);

          const fieldName = ann.fieldName || `field_${pageIndex + 1}_${idx + 1}`;
          const meta = acroMetaMap.get(fieldName);

          let kind: DetectedFormField['kind'] = 'text';
          let options: string[] | undefined;
          let radioValue: string | undefined;
          let groupName: string | undefined;

          if (ann.checkBox || meta?.kind === 'checkbox') {
            kind = 'checkbox';
          } else if (ann.radioButton || meta?.kind === 'radio') {
            kind = 'radio';
            groupName = fieldName;
            const radioOpts = meta?.options ?? [];
            const existingSameGroup = pageAcroFields.filter(
              (f) => f.kind === 'radio' && f.groupName === fieldName
            ).length + fields.filter((f) => f.kind === 'radio' && f.groupName === fieldName).length;
            radioValue = ann.buttonValue || radioOpts[existingSameGroup] || `option_${existingSameGroup + 1}`;
          } else if (ann.fieldType === 'Ch' || meta?.kind === 'select') {
            kind = 'select';
            const annOpts = (ann.options ?? [])
              .map((o) => o.displayValue || o.exportValue || '')
              .filter(Boolean);
            options = meta?.options && meta.options.length > 0 ? meta.options : annOpts;
          } else if (ann.multiLine || meta?.kind === 'textarea' || nh > 0.065) {
            kind = 'textarea';
          }

          const baseLabel = humanizeFieldName(ann.alternativeText || fieldName);
          const label = kind === 'radio' && radioValue ? `${baseLabel}: ${radioValue}` : baseLabel;

          const field: DetectedFormField = {
            id: ann.id || `acro-${pageIndex}-${idx}`,
            pageIndex,
            kind,
            source: 'acroform',
            label,
            acroName: fieldName,
            groupName,
            radioValue,
            options,
            x: nx,
            y: ny,
            w: nw,
            h: nh,
            fontSize: kind === 'textarea' ? 11 : 12,
            readOnly: Boolean(ann.readOnly),
          };

          pageAcroFields.push(field);
          fields.push(field);
          acroCount += 1;

          const valueKey = kind === 'radio' && groupName ? groupName : fieldName;
          if (!(valueKey in initialValues)) {
            if (meta?.initialValue !== undefined) {
              initialValues[valueKey] = meta.initialValue;
            } else if (kind === 'checkbox') {
              initialValues[valueKey] = Boolean(ann.fieldValue && ann.fieldValue !== 'Off');
            } else if (typeof ann.fieldValue === 'string') {
              initialValues[valueKey] = ann.fieldValue;
            } else {
              initialValues[valueKey] = '';
            }
          }
        }

        if (pageAcroFields.length === 0) {
          usedFlatScan = true;
          const flatFields = await detectFlatFieldsOnPage(page, pageIndex);
          for (const flat of flatFields) {
            fields.push(flat);
            initialValues[flat.id] = flat.kind === 'checkbox' ? false : '';
            detectedCount += 1;
          }
        }
      } finally {
        page.cleanup();
      }
    }
  } finally {
    if (usedFlatScan) {
      await releaseOcrWorker();
    }
  }

  return {
    pageCount,
    fields,
    initialValues,
    acroCount,
    detectedCount,
  };
}

export async function rescanFlatFieldsForPdf(
  docKey: string,
  pdfBytes: Uint8Array,
  existingFields: DetectedFormField[]
): Promise<DetectedFormField[]> {
  const doc = await getPdfDocument(docKey, pdfBytes);
  const discovered: DetectedFormField[] = [];

  try {
    for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex += 1) {
      const page = await doc.getPage(pageIndex + 1);
      try {
        const pageExisting = existingFields.filter((f) => f.pageIndex === pageIndex);
        const flat = await detectFlatFieldsOnPage(page, pageIndex, pageExisting);
        discovered.push(...flat);
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await releaseOcrWorker();
  }

  return discovered;
}
