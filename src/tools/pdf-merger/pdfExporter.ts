import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib';
import { zipSync } from 'fflate';
import { renderPdfBytesToPngPages } from './pdfThumbnails';
import type { RasterizedPdfPage } from './pdfThumbnails';
import type {
  PageEntry,
  PageNumberFormat,
  PdfBuildOptions,
  PdfMetadata,
  SignAnnotation,
  SourcePdf,
  WatermarkSettings,
} from './types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

function canvasToEncodedBytes(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png',
  quality?: number
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas image.'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buffer) => resolve(new Uint8Array(buffer)))
          .catch(reject);
      },
      mimeType,
      quality
    );
  });
}

export async function buildCompressedPdfFromCanvases(
  rasterPages: RasterizedPdfPage[],
  quality: number,
  metadata?: PdfMetadata
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  if (metadata) {
    applyPdfMetadata(outDoc, metadata);
  }

  for (const item of rasterPages) {
    const jpgBytes = await canvasToEncodedBytes(item.canvas, 'image/jpeg', quality);
    const embedded = await outDoc.embedJpg(jpgBytes);
    const page = outDoc.addPage([item.widthPt, item.heightPt]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: item.widthPt,
      height: item.heightPt,
    });
  }

  const saved = await outDoc.save();
  return new Uint8Array(saved);
}

export async function buildA4PdfBytesFromCanvases(
  canvases: HTMLCanvasElement[],
  usePng: boolean,
  title?: string
): Promise<Uint8Array> {
  const A4_WIDTH = 595.28;
  const A4_HEIGHT = 841.89;
  const MARGIN = 24;

  const outDoc = await PDFDocument.create();
  if (title && title.trim()) {
    outDoc.setTitle(title.trim());
  }

  for (const canvas of canvases) {
    const imgBytes = usePng
      ? await canvasToEncodedBytes(canvas, 'image/png')
      : await canvasToEncodedBytes(canvas, 'image/jpeg', 0.92);
    const embedded = usePng
      ? await outDoc.embedPng(imgBytes)
      : await outDoc.embedJpg(imgBytes);
    const page = outDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    const maxW = A4_WIDTH - MARGIN * 2;
    const maxH = A4_HEIGHT - MARGIN * 2;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    const x = (A4_WIDTH - drawW) / 2;
    const y = (A4_HEIGHT - drawH) / 2;

    page.drawRectangle({
      x: 0,
      y: 0,
      width: A4_WIDTH,
      height: A4_HEIGHT,
      color: rgb(1, 1, 1),
    });

    page.drawImage(embedded, {
      x,
      y,
      width: drawW,
      height: drawH,
    });
  }

  const saved = await outDoc.save();
  return new Uint8Array(saved);
}

function parseHexRgb(hex?: string) {
  const fallback = rgb(0.04, 0.04, 0.05);
  if (!hex) return fallback;
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return fallback;
  }
  return rgb(r / 255, g / 255, b / 255);
}

function mapVisualPointToPdf(
  unrotatedW: number,
  unrotatedH: number,
  rotationDeg: number,
  u: number,
  v: number
): { x: number; y: number } {
  const norm = ((rotationDeg % 360) + 360) % 360;
  if (norm === 90) {
    return { x: v, y: u };
  }
  if (norm === 180) {
    return { x: unrotatedW - u, y: v };
  }
  if (norm === 270) {
    return { x: unrotatedW - v, y: unrotatedH - u };
  }
  return { x: u, y: unrotatedH - v };
}

export async function buildSignedPdfBytes(
  sources: SourcePdf[],
  pages: PageEntry[],
  annotations: SignAnnotation[],
  signatureImages: Map<string, Uint8Array>,
  metadata: PdfMetadata
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  applyPdfMetadata(outDoc, metadata);

  const loadedMap = await loadReferencedSources(sources, pages);
  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const embeddedSignatures = new Map<string, PDFImage>();

  for (const entry of pages) {
    const srcDoc = loadedMap.get(entry.sourceId);
    if (!srcDoc) continue;

    const [copied] = await outDoc.copyPages(srcDoc, [entry.pageIndex]);
    if (entry.rotation !== 0) {
      copied.setRotation(degrees((copied.getRotation().angle + entry.rotation) % 360));
    }

    const pageAnnotations = annotations.filter((ann) => ann.pageId === entry.id);
    if (pageAnnotations.length > 0) {
      const { width: unrotW, height: unrotH } = copied.getSize();
      const totalRot = ((copied.getRotation().angle % 360) + 360) % 360;
      const visW = totalRot === 90 || totalRot === 270 ? unrotH : unrotW;
      const visH = totalRot === 90 || totalRot === 270 ? unrotW : unrotH;
      const drawRot = totalRot === 270 ? -90 : totalRot;

      for (const ann of pageAnnotations) {
        const u = ann.x * visW;
        const v = ann.y * visH;
        const vw = ann.w * visW;
        const vh = ann.h * visH;

        if (ann.kind === 'signature' && ann.signatureId) {
          let embedded = embeddedSignatures.get(ann.signatureId);
          if (!embedded) {
            const rawPng = signatureImages.get(ann.signatureId);
            if (!rawPng) continue;
            embedded = await outDoc.embedPng(rawPng);
            embeddedSignatures.set(ann.signatureId, embedded);
          }
          const pt = mapVisualPointToPdf(unrotW, unrotH, totalRot, u, v + vh);
          copied.drawImage(embedded, {
            x: pt.x,
            y: pt.y,
            width: vw,
            height: vh,
            rotate: degrees(drawRot),
          });
        } else if (ann.kind === 'check') {
          const strokeColor = parseHexRgb(ann.color);
          const thickness = Math.max(1.8, Math.min(vw, vh) * 0.11);
          const p1 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.18, v + vh * 0.54);
          const p2 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.42, v + vh * 0.78);
          const p3 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.84, v + vh * 0.24);
          copied.drawLine({ start: p1, end: p2, thickness, color: strokeColor });
          copied.drawLine({ start: p2, end: p3, thickness, color: strokeColor });
        } else if (ann.kind === 'text' || ann.kind === 'date') {
          const content = (ann.text ?? '').trim();
          if (!content) continue;
          const fontSize = Math.max(8, Math.min(48, ann.fontSize ?? 14));
          const textColor = parseHexRgb(ann.color);
          const font = ann.kind === 'date' ? fontBold : fontRegular;
          const lines = content.split(/\r?\n/);
          const lineHeight = fontSize * 1.2;
          lines.forEach((line, lineIdx) => {
            if (!line) return;
            const baselineV = v + 4 + fontSize + lineIdx * lineHeight;
            const pt = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + 4, baselineV);
            copied.drawText(line, {
              x: pt.x,
              y: pt.y,
              size: fontSize,
              font,
              color: textColor,
              rotate: degrees(drawRot),
            });
          });
        }
      }
    }

    outDoc.addPage(copied);
  }

  const saved = await outDoc.save();
  return new Uint8Array(saved);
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
