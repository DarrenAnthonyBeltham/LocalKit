import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import {
  applyAdaptiveEnhance,
  isPageMostlyUniformWhite,
  releaseOcrWorker,
  runCanvasOcr,
} from '../../lib/ocr-engine';
import type { ExtractedPageLine, RawExtractedPage } from './types';

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (typeof window === 'undefined') {
    throw new Error('PDF text extraction runs only in the browser.');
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

function isTextItem(item: unknown): item is TextItem {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    typeof (item as { str: unknown }).str === 'string'
  );
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 11;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function extractPageLines(items: readonly unknown[]): {
  lines: ExtractedPageLine[];
  medianFontSize: number;
  rawText: string;
} {
  const lines: ExtractedPageLine[] = [];
  const lineFontSizes: number[] = [];
  let currentLine = '';
  let currentFontSizes: number[] = [];
  let lastY: number | null = null;
  let pendingParagraphBreak = false;

  const flushLine = () => {
    const trimmed = currentLine.trim().replace(/\s{2,}/g, ' ');
    if (trimmed.length > 0) {
      const avgSize =
        currentFontSizes.length > 0
          ? currentFontSizes.reduce((acc, val) => acc + val, 0) / currentFontSizes.length
          : 11;
      lines.push({
        text: trimmed,
        fontSize: avgSize,
        isParagraphBreak: pendingParagraphBreak,
      });
      lineFontSizes.push(avgSize);
      pendingParagraphBreak = false;
    }
    currentLine = '';
    currentFontSizes = [];
  };

  for (const rawItem of items) {
    if (!isTextItem(rawItem)) continue;
    const text = rawItem.str;
    const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [];
    const yCoord = typeof transform[5] === 'number' ? transform[5] : null;
    const scaleX = typeof transform[0] === 'number' ? Math.abs(transform[0]) : 0;
    const scaleY = typeof transform[3] === 'number' ? Math.abs(transform[3]) : 0;
    const itemFontSize =
      typeof rawItem.height === 'number' && rawItem.height > 0
        ? rawItem.height
        : Math.max(scaleX, scaleY, 11);

    if (lastY !== null && yCoord !== null && Math.abs(yCoord - lastY) > 4) {
      const deltaY = Math.abs(yCoord - lastY);
      flushLine();
      if (deltaY > Math.max(16, itemFontSize * 1.45)) {
        pendingParagraphBreak = true;
      }
    }

    if (text.length > 0) {
      if (
        currentLine.length > 0 &&
        !currentLine.endsWith(' ') &&
        !currentLine.endsWith('-') &&
        !text.startsWith(' ') &&
        !/^[,.;:!?)\]]/.test(text)
      ) {
        currentLine += ' ';
      }
      currentLine += text;
      if (text.trim().length > 0) {
        currentFontSizes.push(itemFontSize);
      }
    }

    if (rawItem.hasEOL) {
      flushLine();
      lastY = null;
    } else if (yCoord !== null) {
      lastY = yCoord;
    }
  }

  flushLine();

  const medianFontSize = computeMedian(lineFontSizes);
  const rawText = lines.map((line) => line.text).join('\n');

  return { lines, medianFontSize, rawText };
}

function classifyPdfError(err: unknown): Error {
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);
  const lower = `${name} ${message}`.toLowerCase();

  if (lower.includes('password') || lower.includes('encrypted')) {
    return new Error(
      'This PDF is encrypted or password-protected. Unlock the PDF locally first, then drop it back in.'
    );
  }

  if (
    lower.includes('invalidpdf') ||
    lower.includes('corrupt') ||
    lower.includes('unexpected end') ||
    lower.includes('bad x') ||
    lower.includes('missing pdf') ||
    lower.includes('formaterror') ||
    lower.includes('stream must have data')
  ) {
    return new Error(
      'Unable to parse this PDF because the file is corrupted or malformed.'
    );
  }

  return new Error(
    message || 'Failed to extract readable text from this PDF file.'
  );
}

export async function extractPagesFromPdfBytes(
  bytes: Uint8Array
): Promise<{ pages: RawExtractedPage[]; pageCount: number }> {
  if (bytes.byteLength === 0) {
    throw new Error('The selected PDF file is empty (0 bytes).');
  }

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });

  try {
    const doc = await loadingTask.promise;
    if (doc.numPages === 0) {
      throw new Error('This PDF contains zero pages.');
    }

    const pages: RawExtractedPage[] = [];
    let totalCharacters = 0;
    let ocrPagesUsed = 0;
    const maxOcrPages = 12;

    try {
      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        const page = await doc.getPage(pageNum);
        try {
          const textContent = await page.getTextContent();
          const extracted = extractPageLines(textContent.items);
          const nativeChars = extracted.rawText.trim().length;

          if (nativeChars >= 25 || ocrPagesUsed >= maxOcrPages) {
            totalCharacters += nativeChars;
            pages.push({
              pageNumber: pageNum,
              lines: extracted.lines,
              medianFontSize: extracted.medianFontSize,
              rawText: extracted.rawText,
            });
            continue;
          }

          ocrPagesUsed += 1;
          const canvas = document.createElement('canvas');
          try {
            const viewport = page.getViewport({ scale: 2.2 });
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport, canvas }).promise;
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              if (!isPageMostlyUniformWhite(imgData.data, canvas.width, canvas.height)) {
                applyAdaptiveEnhance(imgData.data, canvas.width, canvas.height, {
                  strokeHeal: 0.2,
                });
                ctx.putImageData(imgData, 0, 0);
              }
              const result = await runCanvasOcr(canvas);
              const textLines = result.text
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean);
              const rawOcr = textLines.join('\n');
              if (rawOcr.length > nativeChars) {
                const lines: ExtractedPageLine[] = textLines.map((text, idx) => ({
                  text,
                  fontSize: idx === 0 && text.length <= 72 ? 14 : 11,
                  isParagraphBreak:
                    idx > 0 && text.length <= 60 && !/[.,;:]$/.test(textLines[idx - 1]),
                }));
                totalCharacters += rawOcr.length;
                pages.push({
                  pageNumber: pageNum,
                  lines,
                  medianFontSize: 11,
                  rawText: rawOcr,
                });
                continue;
              }
            }
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }

          totalCharacters += nativeChars;
          pages.push({
            pageNumber: pageNum,
            lines: extracted.lines,
            medianFontSize: extracted.medianFontSize,
            rawText: extracted.rawText,
          });
        } finally {
          page.cleanup();
        }
      }
    } finally {
      if (ocrPagesUsed > 0) {
        await releaseOcrWorker();
      }
    }

    if (totalCharacters === 0) {
      throw new Error(
        'No readable text was found in this PDF even after local OCR fallback.'
      );
    }

    return {
      pages,
      pageCount: doc.numPages,
    };
  } catch (err) {
    throw classifyPdfError(err);
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractPagesFromPdfFile(
  file: File
): Promise<{ pages: RawExtractedPage[]; pageCount: number }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return extractPagesFromPdfBytes(bytes);
}
