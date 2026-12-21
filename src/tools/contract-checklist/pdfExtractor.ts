import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import {
  applyAdaptiveEnhance,
  isPageMostlyUniformWhite,
  releaseOcrWorker,
  runCanvasOcr,
} from '../../lib/ocr-engine';

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (typeof window === 'undefined') {
    throw new Error('PDF extraction is only available in the browser.');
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

function formatPageTextItems(items: readonly unknown[]): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const rawItem of items) {
    if (!isTextItem(rawItem)) continue;
    const text = rawItem.str;
    const yCoord = Array.isArray(rawItem.transform) && typeof rawItem.transform[5] === 'number'
      ? rawItem.transform[5]
      : null;

    if (lastY !== null && yCoord !== null && Math.abs(yCoord - lastY) > 4) {
      const trimmedLine = currentLine.trim();
      if (trimmedLine.length > 0) {
        lines.push(trimmedLine);
      }
      if (Math.abs(yCoord - lastY) > 18 && lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      currentLine = '';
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
    }

    if (rawItem.hasEOL) {
      const trimmedLine = currentLine.trim();
      if (trimmedLine.length > 0) {
        lines.push(trimmedLine);
      }
      currentLine = '';
      lastY = null;
    } else if (yCoord !== null) {
      lastY = yCoord;
    }
  }

  const trailing = currentLine.trim();
  if (trailing.length > 0) {
    lines.push(trailing);
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
}

function classifyPdfError(err: unknown): Error {
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);
  const lower = `${name} ${message}`.toLowerCase();

  if (lower.includes('password') || lower.includes('encrypted')) {
    return new Error(
      'This PDF is password-protected or encrypted. Unlock the PDF first or paste the contract text directly.'
    );
  }

  if (
    lower.includes('invalidpdf') ||
    lower.includes('corrupt') ||
    lower.includes('unexpected end') ||
    lower.includes('bad x') ||
    lower.includes('missing pdf') ||
    lower.includes('formaterror')
  ) {
    return new Error(
      'Unable to read this PDF because the file appears corrupted or malformed.'
    );
  }

  return new Error(
    message || 'Failed to extract text from the selected PDF file.'
  );
}

export async function extractTextFromPdfFile(file: File): Promise<PdfExtractionResult> {
  const pdfjs = await loadPdfJs();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength === 0) {
    throw new Error('The selected PDF file is empty.');
  }

  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });

  try {
    const doc = await loadingTask.promise;
    const pagesText: string[] = [];

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      try {
        const textContent = await page.getTextContent();
        const formatted = formatPageTextItems(textContent.items);
        if (formatted.length > 0) {
          pagesText.push(formatted);
        }
      } finally {
        page.cleanup();
      }
    }

    let combined = pagesText.join('\n\n').trim();
    if (combined.length < 40) {
      const ocrPagesText: string[] = [];
      const maxOcrPages = Math.min(doc.numPages, 10);
      try {
        for (let pageNum = 1; pageNum <= maxOcrPages; pageNum++) {
          const page = await doc.getPage(pageNum);
          const canvas = document.createElement('canvas');
          try {
            const viewport = page.getViewport({ scale: 2.0 });
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) continue;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            if (!isPageMostlyUniformWhite(imageData.data, canvas.width, canvas.height)) {
              applyAdaptiveEnhance(imageData.data, canvas.width, canvas.height, {
                strokeHeal: 0.15,
                whiteClip: 0.96,
                blackFloor: 0.54,
                gamma: 1.9,
              });
              ctx.putImageData(imageData, 0, 0);
            }
            const ocrResult = await runCanvasOcr(canvas);
            const cleaned = ocrResult.text.trim();
            if (cleaned.length > 0) {
              ocrPagesText.push(cleaned);
            }
          } finally {
            canvas.width = 0;
            canvas.height = 0;
            page.cleanup();
          }
        }
      } finally {
        await releaseOcrWorker();
      }
      const ocrCombined = ocrPagesText.join('\n\n').trim();
      if (ocrCombined.length > combined.length) {
        combined = ocrCombined;
      }
    }

    if (combined.length === 0) {
      throw new Error(
        'No readable text found in this PDF even after local OCR fallback. Please paste the contract text directly.'
      );
    }

    return {
      text: combined,
      pageCount: doc.numPages,
    };
  } catch (err) {
    throw classifyPdfError(err);
  } finally {
    await loadingTask.destroy();
  }
}
