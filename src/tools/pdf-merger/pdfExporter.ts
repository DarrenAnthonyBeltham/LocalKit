import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import { zipSync } from 'fflate';
import { renderPdfBytesToPngPages } from './pdfThumbnails';
import type {
  PageEntry,
  PageNumberFormat,
  PdfBuildOptions,
  PdfMetadata,
  SourcePdf,
  WatermarkSettings,
} from './types';

export function parseSplitRange(range: string, totalPages: number): number[] {
  const indices = new Set<number>();
  range
    .split(',')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .forEach((part) => {
      if (part.includes('-')) {
        const [startRaw, endRaw] = part.split('-').map((value) => Number(value.trim()));
        if (!Number.isInteger(startRaw) || !Number.isInteger(endRaw) || startRaw > endRaw) {
          return;
        }
        const start = Math.max(1, startRaw);
        const end = Math.min(totalPages, endRaw);
        for (let i = start; i <= end; i++) {
          indices.add(i - 1);
        }
      } else {
        const pageNumber = Number(part);
        if (Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= totalPages) {
          indices.add(pageNumber - 1);
        }
      }
    });

  return Array.from(indices).sort((a, b) => a - b);
}

function formatPageNumberLabel(
  format: PageNumberFormat,
  pageNumber: number,
  totalPages: number
): string {
  if (format === 'x-of-n') {
    return `${pageNumber} / ${totalPages}`;
  }
  if (format === 'page-x') {
    return `Page ${pageNumber}`;
  }
  return '';
}

function sanitizeFileSegment(filename: string): string {
  const withoutExtension = filename.replace(/\.(pdf|jpe?g|png)$/i, '');
  const cleaned = withoutExtension
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'document';
}

function applyPdfMetadata(doc: PDFDocument, metadata: PdfMetadata): void {
  const title = metadata.title.trim();
  const author = metadata.author.trim();
  const subject = metadata.subject.trim();
  if (title) {
    doc.setTitle(title);
  }
  if (author) {
    doc.setAuthor(author);
  }
  if (subject) {
    doc.setSubject(subject);
  }
}

function drawWatermark(
  page: PDFPage,
  watermark: WatermarkSettings,
  watermarkFont: PDFFont
): void {
  const text = watermark.text.trim();
  if (!text) return;

  const { width, height } = page.getSize();
  const fontSize = Math.min(72, Math.max(18, watermark.fontSize));
  const opacity = Math.min(0.6, Math.max(0.05, watermark.opacity));
  const textWidth = watermarkFont.widthOfTextAtSize(text, fontSize);
  const color = rgb(0.42, 0.42, 0.46);

  if (watermark.mode === 'tiled') {
    const angleDeg = 35;
    const stepX = Math.max(textWidth + fontSize * 2.2, 160);
    const stepY = Math.max(fontSize * 3.8, 120);
    const cols = Math.ceil(width / stepX) + 2;
    const rows = Math.ceil(height / stepY) + 2;

    for (let row = -1; row <= rows; row++) {
      const offsetX = row % 2 !== 0 ? stepX * 0.5 : 0;
      for (let col = -1; col <= cols; col++) {
        page.drawText(text, {
          x: col * stepX - offsetX,
          y: row * stepY,
          size: fontSize,
          font: watermarkFont,
          color,
          opacity,
          rotate: degrees(angleDeg),
        });
      }
    }
    return;
  }

  const angleDeg = 40;
  const rad = (angleDeg * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const halfW = textWidth / 2;
  const halfH = fontSize * 0.35;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  page.drawText(text, {
    x: cx - halfW * cos + halfH * sin,
    y: cy - halfW * sin - halfH * cos,
    size: fontSize,
    font: watermarkFont,
    color,
    opacity,
    rotate: degrees(angleDeg),
  });
}

function stampPage(
  page: PDFPage,
  watermark: WatermarkSettings,
  watermarkFont: PDFFont | null,
  pageNumberText: string,
  pageNumberFont: PDFFont | null
): void {
  const { width } = page.getSize();

  if (watermarkFont && watermark.text.trim()) {
    drawWatermark(page, watermark, watermarkFont);
  }

  if (pageNumberFont && pageNumberText) {
    const fontSize = 10;
    const textWidth = pageNumberFont.widthOfTextAtSize(pageNumberText, fontSize);
    page.drawText(pageNumberText, {
      x: Math.max(16, (width - textWidth) / 2),
      y: 20,
      size: fontSize,
      font: pageNumberFont,
      color: rgb(0.35, 0.35, 0.4),
    });
  }
}

async function loadReferencedSources(
  sources: SourcePdf[],
  selectedPages: PageEntry[]
): Promise<Map<string, PDFDocument>> {
  const neededIds = new Set(selectedPages.map((entry) => entry.sourceId));
  const loadedMap = new Map<string, PDFDocument>();

  for (const src of sources) {
    if (!neededIds.has(src.id)) continue;
    loadedMap.set(src.id, await PDFDocument.load(src.bytes));
  }

  return loadedMap;
}

export async function buildMergedPdfBytes(
  sources: SourcePdf[],
  selectedPages: PageEntry[],
  options: PdfBuildOptions
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  applyPdfMetadata(outDoc, options.metadata);

  const loadedMap = await loadReferencedSources(sources, selectedPages);

  const activeWatermark: WatermarkSettings = {
    ...options.watermark,
    text: options.isPro ? options.watermark.text.trim() : '',
  };
  const shouldNumber = options.isPro && options.pageNumberFormat !== 'none';

  const watermarkFont = activeWatermark.text
    ? await outDoc.embedFont(StandardFonts.HelveticaBold)
    : null;
  const pageNumberFont = shouldNumber
    ? await outDoc.embedFont(StandardFonts.Helvetica)
    : null;

  for (let index = 0; index < selectedPages.length; index++) {
    const entry = selectedPages[index];
    const srcDoc = loadedMap.get(entry.sourceId);
    if (!srcDoc) continue;

    const [copied] = await outDoc.copyPages(srcDoc, [entry.pageIndex]);
    if (entry.rotation !== 0) {
      copied.setRotation(degrees((copied.getRotation().angle + entry.rotation) % 360));
    }

    const pageNumberText = shouldNumber
      ? formatPageNumberLabel(options.pageNumberFormat, index + 1, selectedPages.length)
      : '';

    stampPage(copied, activeWatermark, watermarkFont, pageNumberText, pageNumberFont);
    outDoc.addPage(copied);
  }

  const saved = await outDoc.save();
  return new Uint8Array(saved);
}

export async function buildSplitZipBytes(
  sources: SourcePdf[],
  selectedPages: PageEntry[],
  options: PdfBuildOptions
): Promise<Uint8Array> {
  const loadedMap = await loadReferencedSources(sources, selectedPages);
  const activeWatermark: WatermarkSettings = {
    ...options.watermark,
    text: options.isPro ? options.watermark.text.trim() : '',
  };
  const shouldNumber = options.isPro && options.pageNumberFormat !== 'none';
  const padWidth = Math.max(2, String(selectedPages.length).length);
  const zipEntries: Record<string, Uint8Array> = {};

  for (let index = 0; index < selectedPages.length; index++) {
    const entry = selectedPages[index];
    const srcDoc = loadedMap.get(entry.sourceId);
    if (!srcDoc) continue;

    const singleDoc = await PDFDocument.create();
    applyPdfMetadata(singleDoc, options.metadata);

    const [copied] = await singleDoc.copyPages(srcDoc, [entry.pageIndex]);
    if (entry.rotation !== 0) {
      copied.setRotation(degrees((copied.getRotation().angle + entry.rotation) % 360));
    }

    const watermarkFont = activeWatermark.text
      ? await singleDoc.embedFont(StandardFonts.HelveticaBold)
      : null;
    const pageNumberFont = shouldNumber
      ? await singleDoc.embedFont(StandardFonts.Helvetica)
      : null;

    const pageNumberText = shouldNumber
      ? formatPageNumberLabel(options.pageNumberFormat, index + 1, selectedPages.length)
      : '';

    stampPage(copied, activeWatermark, watermarkFont, pageNumberText, pageNumberFont);
    singleDoc.addPage(copied);

    const singleBytes = await singleDoc.save();
    const paddedIndex = String(index + 1).padStart(padWidth, '0');
    const safeName = sanitizeFileSegment(entry.sourceName);
    const entryFilename = `page-${paddedIndex}-${safeName}.pdf`;
    zipEntries[entryFilename] = new Uint8Array(singleBytes);
  }

  return new Uint8Array(zipSync(zipEntries, { level: 6 }));
}

export async function buildPngZipBytes(
  sources: SourcePdf[],
  selectedPages: PageEntry[],
  options: PdfBuildOptions
): Promise<Uint8Array> {
  const compiledPdf = await buildMergedPdfBytes(sources, selectedPages, options);
  const pngPages = await renderPdfBytesToPngPages(compiledPdf, 2.0);
  const padWidth = Math.max(2, String(selectedPages.length).length);
  const zipEntries: Record<string, Uint8Array> = {};

  for (let index = 0; index < pngPages.length; index++) {
    const entry = selectedPages[index];
    const paddedIndex = String(index + 1).padStart(padWidth, '0');
    const safeName = sanitizeFileSegment(entry ? entry.sourceName : 'page');
    const entryFilename = `page-${paddedIndex}-${safeName}.png`;
    zipEntries[entryFilename] = new Uint8Array(pngPages[index]);
  }

  return new Uint8Array(zipSync(zipEntries, { level: 6 }));
}

export function downloadBlob(bytes: Uint8Array, mimeType: string, filename: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
