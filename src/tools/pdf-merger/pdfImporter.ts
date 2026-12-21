import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFImage } from 'pdf-lib';
import type { SourceKind } from './types';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const IMAGE_PAGE_MARGIN = 36;

export function classifyInputFile(file: File): SourceKind | null {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'image/avif' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.avif')
  ) {
    return 'image';
  }
  return null;
}

async function decodeImageToPngBytes(file: File): Promise<Uint8Array> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, bitmap.width);
      canvas.height = Math.max(1, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas context.');
      }
      ctx.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Failed to encode fallback PNG.'));
          }
        }, 'image/png');
      });
      canvas.width = 0;
      canvas.height = 0;
      return new Uint8Array(await blob.arrayBuffer());
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Unable to decode image file.'));
      element.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth || img.width);
    canvas.height = Math.max(1, img.naturalHeight || img.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas context.');
    }
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Failed to encode fallback PNG.'));
        }
      }, 'image/png');
    });
    canvas.width = 0;
    canvas.height = 0;
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function embedImageWithFallback(doc: PDFDocument, file: File): Promise<PDFImage> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const lower = file.name.toLowerCase();
  const prefersJpeg =
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg');

  try {
    return prefersJpeg ? await doc.embedJpg(rawBytes) : await doc.embedPng(rawBytes);
  } catch {
    try {
      return prefersJpeg ? await doc.embedPng(rawBytes) : await doc.embedJpg(rawBytes);
    } catch {
      const normalizedPng = await decodeImageToPngBytes(file);
      return doc.embedPng(normalizedPng);
    }
  }
}

export async function convertImageFileToA4PdfBytes(file: File): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const embedded = await embedImageWithFallback(doc, file);
  const page = doc.addPage([A4_WIDTH, A4_HEIGHT]);

  const maxWidth = A4_WIDTH - IMAGE_PAGE_MARGIN * 2;
  const maxHeight = A4_HEIGHT - IMAGE_PAGE_MARGIN * 2;
  const scale = Math.min(maxWidth / embedded.width, maxHeight / embedded.height);
  const drawWidth = embedded.width * scale;
  const drawHeight = embedded.height * scale;
  const x = (A4_WIDTH - drawWidth) / 2;
  const y = (A4_HEIGHT - drawHeight) / 2;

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
    width: drawWidth,
    height: drawHeight,
  });

  const saved = await doc.save();
  return new Uint8Array(saved);
}

export async function createSampleThreePagePdf(): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle('LocalKit Swiss Workbench Specification');
  doc.setAuthor('LocalKit Studio');
  doc.setSubject('3-Page Local PDF Organizer Sample');

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const black = rgb(0.06, 0.06, 0.08);
  const darkGray = rgb(0.28, 0.28, 0.31);
  const midGray = rgb(0.55, 0.55, 0.58);
  const ruleGray = rgb(0.84, 0.84, 0.86);
  const surfaceGray = rgb(0.96, 0.96, 0.97);

  const drawFrame = (pageIndex: number, sectionTitle: string) => {
    const page = doc.addPage([A4_WIDTH, A4_HEIGHT]);
    const margin = 48;

    page.drawRectangle({
      x: 0,
      y: 0,
      width: A4_WIDTH,
      height: A4_HEIGHT,
      color: rgb(1, 1, 1),
    });

    page.drawLine({
      start: { x: margin, y: A4_HEIGHT - 44 },
      end: { x: A4_WIDTH - margin, y: A4_HEIGHT - 44 },
      thickness: 1.5,
      color: black,
    });

    page.drawText('LOCALKIT | SWISS WORKBENCH', {
      x: margin,
      y: A4_HEIGHT - 36,
      size: 9,
      font: fontMono,
      color: black,
    });

    page.drawText(`SHEET 0${pageIndex + 1} / 03`, {
      x: A4_WIDTH - margin - 74,
      y: A4_HEIGHT - 36,
      size: 9,
      font: fontMono,
      color: midGray,
    });

    page.drawText(sectionTitle, {
      x: margin,
      y: A4_HEIGHT - 96,
      size: 24,
      font: fontBold,
      color: black,
    });

    page.drawLine({
      start: { x: margin, y: 52 },
      end: { x: A4_WIDTH - margin, y: 52 },
      thickness: 0.75,
      color: ruleGray,
    });

    page.drawText('100% CLIENT-SIDE PROCESSING • ZERO BYTES UPLOADED', {
      x: margin,
      y: 36,
      size: 8,
      font: fontMono,
      color: midGray,
    });

    page.drawText(`A4 595 x 842 PT`, {
      x: A4_WIDTH - margin - 78,
      y: 36,
      size: 8,
      font: fontMono,
      color: midGray,
    });

    return page;
  };

  const page1 = drawFrame(0, '01. Architecture Brief');
  page1.drawText('Modular Document Pipeline', {
    x: 48,
    y: A4_HEIGHT - 122,
    size: 12,
    font: fontRegular,
    color: darkGray,
  });

  page1.drawRectangle({
    x: 48,
    y: A4_HEIGHT - 290,
    width: A4_WIDTH - 96,
    height: 130,
    color: surfaceGray,
    borderColor: ruleGray,
    borderWidth: 1,
  });

  page1.drawText('SPECIFICATION SUMMARY', {
    x: 68,
    y: A4_HEIGHT - 190,
    size: 9,
    font: fontMono,
    color: midGray,
  });

  const p1Lines = [
    '• Reorder thumbnails via HTML5 drag-and-drop or keyboard history stack',
    '• Mix JPG and PNG images directly into A4 document streams locally',
    '• Apply diagonal or tiled vector watermarks and PDF metadata fields',
    '• Export merged PDFs, individual PDF ZIP archives, or 2x DPI PNG ZIPs',
  ];
  p1Lines.forEach((line, idx) => {
    page1.drawText(line, {
      x: 68,
      y: A4_HEIGHT - 216 - idx * 18,
      size: 10.5,
      font: fontRegular,
      color: black,
    });
  });

  for (let col = 0; col < 3; col++) {
    const boxX = 48 + col * 172;
    page1.drawRectangle({
      x: boxX,
      y: 260,
      width: 156,
      height: 180,
      borderColor: ruleGray,
      borderWidth: 1,
      color: rgb(1, 1, 1),
    });
    page1.drawRectangle({
      x: boxX,
      y: 410,
      width: 156,
      height: 30,
      color: col === 0 ? black : surfaceGray,
    });
    page1.drawText(`MODULE 0${col + 1}`, {
      x: boxX + 14,
      y: 421,
      size: 9,
      font: fontMono,
      color: col === 0 ? rgb(1, 1, 1) : black,
    });
    const labels = [
      ['LAZY RENDER', '0.25x preview', '2.0x PNG export'],
      ['BULK EDIT', 'Shift-click select', 'Undo / Redo'],
      ['METADATA', 'Title & Author', 'Subject tagging'],
    ][col];
    page1.drawText(labels[0], {
      x: boxX + 14,
      y: 374,
      size: 11,
      font: fontBold,
      color: black,
    });
    page1.drawText(labels[1], {
      x: boxX + 14,
      y: 348,
      size: 9.5,
      font: fontRegular,
      color: darkGray,
    });
    page1.drawText(labels[2], {
      x: boxX + 14,
      y: 330,
      size: 9.5,
      font: fontRegular,
      color: darkGray,
    });
  }

  const page2 = drawFrame(1, '02. Telemetry & Benchmarks');
  page2.drawText('Local Memory Throughput Reference', {
    x: 48,
    y: A4_HEIGHT - 122,
    size: 12,
    font: fontRegular,
    color: darkGray,
  });

  const rows: [string, string, string, number][] = [
    ['PDF-LIB MERGE', 'Vector Copy', '12 ms', 0.92],
    ['PDF.JS THUMB', 'Scale 0.25x', '18 ms', 0.78],
    ['PNG ZIP EXPORT', 'Scale 2.00x', '64 ms', 0.65],
    ['FFLATE ZIP', 'Level 6 Deflate', '9 ms', 0.96],
    ['IMAGE TO A4', 'Centered Fit', '22 ms', 0.84],
  ];

  const tableTop = A4_HEIGHT - 180;
  page2.drawRectangle({
    x: 48,
    y: tableTop - 28,
    width: A4_WIDTH - 96,
    height: 28,
    color: black,
  });

  page2.drawText('OPERATION', { x: 60, y: tableTop - 18, size: 8.5, font: fontMono, color: rgb(1, 1, 1) });
  page2.drawText('PIPELINE', { x: 205, y: tableTop - 18, size: 8.5, font: fontMono, color: rgb(1, 1, 1) });
  page2.drawText('LATENCY', { x: 340, y: tableTop - 18, size: 8.5, font: fontMono, color: rgb(1, 1, 1) });
  page2.drawText('EFFICIENCY', { x: 430, y: tableTop - 18, size: 8.5, font: fontMono, color: rgb(1, 1, 1) });

  rows.forEach(([op, mode, latency, ratio], idx) => {
    const rowY = tableTop - 28 - (idx + 1) * 44;
    page2.drawRectangle({
      x: 48,
      y: rowY,
      width: A4_WIDTH - 96,
      height: 44,
      color: idx % 2 === 0 ? rgb(1, 1, 1) : surfaceGray,
      borderColor: ruleGray,
      borderWidth: 0.5,
    });
    page2.drawText(op, { x: 60, y: rowY + 18, size: 9.5, font: fontBold, color: black });
    page2.drawText(mode, { x: 205, y: rowY + 18, size: 9.5, font: fontRegular, color: darkGray });
    page2.drawText(latency, { x: 340, y: rowY + 18, size: 9.5, font: fontMono, color: black });
    page2.drawRectangle({
      x: 430,
      y: rowY + 17,
      width: 96,
      height: 8,
      color: ruleGray,
    });
    page2.drawRectangle({
      x: 430,
      y: rowY + 17,
      width: Math.round(96 * ratio),
      height: 8,
      color: black,
    });
  });

  const page3 = drawFrame(2, '03. Verification & Sign-Off');
  page3.drawText('Quality Assurance Checklist', {
    x: 48,
    y: A4_HEIGHT - 122,
    size: 12,
    font: fontRegular,
    color: darkGray,
  });

  const checklist = [
    'Drag page cards to test custom ordering and Undo / Redo shortcuts',
    'Shift-click checkboxes to test multi-select floating bulk action bar',
    'Drop a JPG or PNG image to verify automatic A4 page embedding',
    'Set Title, Author, and Subject in Inspector before exporting PDF',
    'Run Export PNG ZIP to generate crisp 2x DPI raster page snapshots',
  ];

  checklist.forEach((item, idx) => {
    const y = A4_HEIGHT - 190 - idx * 42;
    page3.drawRectangle({
      x: 48,
      y: y - 2,
      width: 14,
      height: 14,
      borderColor: black,
      borderWidth: 1.2,
      color: rgb(1, 1, 1),
    });
    page3.drawLine({
      start: { x: 51, y: y + 5 },
      end: { x: 54, y: y + 2 },
      thickness: 1.4,
      color: black,
    });
    page3.drawLine({
      start: { x: 54, y: y + 2 },
      end: { x: 59, y: y + 9 },
      thickness: 1.4,
      color: black,
    });
    page3.drawText(item, {
      x: 74,
      y: y + 1,
      size: 10.5,
      font: fontRegular,
      color: black,
    });
  });

  page3.drawRectangle({
    x: 48,
    y: 120,
    width: A4_WIDTH - 96,
    height: 110,
    borderColor: black,
    borderWidth: 1,
    color: surfaceGray,
  });

  page3.drawText('REVISION STAMP', {
    x: 68,
    y: 204,
    size: 9,
    font: fontMono,
    color: midGray,
  });

  page3.drawText('APPROVED FOR LOCAL DISTRIBUTION', {
    x: 68,
    y: 176,
    size: 14,
    font: fontBold,
    color: black,
  });

  page3.drawText('BUILD: SWISS-WORKBENCH-V2  |  TRANSPORT: OFFLINE  |  PAGES: 03', {
    x: 68,
    y: 146,
    size: 8.5,
    font: fontMono,
    color: darkGray,
  });

  const saved = await doc.save();
  return new File([new Uint8Array(saved)], 'localkit-swiss-sample.pdf', {
    type: 'application/pdf',
  });
}
