import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { SourcePdf } from './types';

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;
const documentCache = new Map<string, Promise<PDFDocumentProxy>>();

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

async function getPdfDocument(source: SourcePdf): Promise<PDFDocumentProxy> {
  const cached = documentCache.get(source.id);
  if (cached) {
    return cached;
  }

  const loadingPromise = loadPdfJs()
    .then(async (pdfjs) => {
      const loadingTask = pdfjs.getDocument({ data: source.bytes.slice() });
      return loadingTask.promise;
    })
    .catch((err) => {
      documentCache.delete(source.id);
      throw err;
    });

  documentCache.set(source.id, loadingPromise);
  return loadingPromise;
}

export async function renderPdfPageThumbnail(
  source: SourcePdf,
  pageIndex: number,
  rotation: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal
): Promise<void> {
  const doc = await getPdfDocument(source);
  if (signal.aborted) return;

  const page = await doc.getPage(pageIndex + 1);
  if (signal.aborted) return;

  const viewport = page.getViewport({
    scale: 0.25,
    rotation: (page.rotate + rotation) % 360,
  });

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
      return;
    }
    throw err;
  } finally {
    signal.removeEventListener('abort', handleAbort);
  }
}

export async function renderPdfBytesToPngPages(
  pdfBytes: Uint8Array,
  scale = 2.0
): Promise<Uint8Array[]> {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: pdfBytes.slice() });
  const doc = await loadingTask.promise;
  const canvas = document.createElement('canvas');
  const pngPages: Uint8Array[] = [];

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const renderTask = page.render({
        canvas,
        viewport,
      });
      await renderTask.promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Failed to encode rendered page as PNG.'));
          }
        }, 'image/png');
      });

      pngPages.push(new Uint8Array(await blob.arrayBuffer()));
      page.cleanup();
    }
    return pngPages;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    await loadingTask.destroy();
  }
}

export async function renderPdfPageCanvas(
  source: SourcePdf,
  pageIndex: number,
  rotation: number,
  scale: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal
): Promise<{ width: number; height: number }> {
  const doc = await getPdfDocument(source);
  if (signal.aborted) return { width: 0, height: 0 };

  const page = await doc.getPage(pageIndex + 1);
  if (signal.aborted) return { width: 0, height: 0 };

  const viewport = page.getViewport({
    scale,
    rotation: (page.rotate + rotation) % 360,
  });

  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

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
    return { width: canvas.width, height: canvas.height };
  } catch (err) {
    if (
      signal.aborted ||
      (err instanceof Error && err.name === 'RenderingCancelledException')
    ) {
      return { width: 0, height: 0 };
    }
    throw err;
  } finally {
    signal.removeEventListener('abort', handleAbort);
  }
}

export interface RasterizedPdfPage {
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
}

export async function rasterizePdfBytesToCanvases(
  pdfBytes: Uint8Array,
  scale: number,
  onProgress?: (completed: number, total: number) => void
): Promise<RasterizedPdfPage[]> {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: pdfBytes.slice() });
  const doc = await loadingTask.promise;
  const pages: RasterizedPdfPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const renderTask = page.render({
        canvas,
        viewport,
      });
      await renderTask.promise;
      page.cleanup();

      pages.push({
        canvas,
        widthPt: Math.max(1, baseViewport.width),
        heightPt: Math.max(1, baseViewport.height),
      });

      if (onProgress) {
        onProgress(pageNum, doc.numPages);
      }
    }
    return pages;
  } catch (err) {
    for (const item of pages) {
      item.canvas.width = 0;
      item.canvas.height = 0;
    }
    throw err;
  } finally {
    await loadingTask.destroy();
  }
}

export async function releasePdfDocument(sourceId: string): Promise<void> {
  const pending = documentCache.get(sourceId);
  if (!pending) return;
  documentCache.delete(sourceId);
  try {
    const doc = await pending;
    await doc.loadingTask.destroy();
  } catch {
    return;
  }
}

export async function releaseAllPdfDocuments(): Promise<void> {
  const ids = Array.from(documentCache.keys());
  await Promise.all(ids.map((id) => releasePdfDocument(id)));
}
