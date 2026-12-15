import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  calculateCategoryTotals,
  formatCurrency,
  type ExpensePackData,
} from './types';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\xFF]/g, '?');
}

function truncateText(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const safe = sanitizeWinAnsi(text);
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let trimmed = safe;
  while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}...`, size) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function decodeDataUrlBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

function drawHorizontalRule(page: PDFPage, y: number, color = rgb(0.84, 0.84, 0.86)) {
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.75,
    color,
  });
}

export async function generateExpensePackPdfBlob(pack: ExpensePackData): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const black = rgb(0.04, 0.04, 0.05);
  const muted = rgb(0.42, 0.42, 0.47);
  const hairline = rgb(0.85, 0.85, 0.87);
  const panelBg = rgb(0.97, 0.97, 0.98);

  const { grandTotal, rows: categoryRows } = calculateCategoryTotals(pack.receipts);
  const dates = pack.receipts
    .map((r) => r.date)
    .filter(Boolean)
    .sort();
  const dateRangeText =
    dates.length > 0 ? `${dates[0]} to ${dates[dates.length - 1]}` : 'No dates';

  let coverPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN;

  coverPage.drawText('EXPENSE REPORT PACK', {
    x: MARGIN,
    y: cursorY - 8,
    size: 9,
    font: fontMonoBold,
    color: muted,
  });

  const generatedLabel = `GENERATED ${new Date().toISOString().slice(0, 10)}`;
  const genWidth = fontMono.widthOfTextAtSize(generatedLabel, 8.5);
  coverPage.drawText(generatedLabel, {
    x: PAGE_WIDTH - MARGIN - genWidth,
    y: cursorY - 8,
    size: 8.5,
    font: fontMono,
    color: muted,
  });

  cursorY -= 32;
  coverPage.drawText(
    truncateText(pack.title.trim() || 'Expense Report Pack', fontBold, 22, PAGE_WIDTH - MARGIN * 2),
    {
      x: MARGIN,
      y: cursorY,
      size: 22,
      font: fontBold,
      color: black,
    }
  );

  cursorY -= 18;
  coverPage.drawText(
    truncateText(
      `Submitter: ${pack.submitter.trim() || 'Team Member'}   |   Currency: ${pack.currency}`,
      fontRegular,
      10,
      PAGE_WIDTH - MARGIN * 2
    ),
    {
      x: MARGIN,
      y: cursorY,
      size: 10,
      font: fontRegular,
      color: muted,
    }
  );

  cursorY -= 14;
  drawHorizontalRule(coverPage, cursorY, black);
  cursorY -= 22;

  const boxGap = 10;
  const boxWidth = (PAGE_WIDTH - MARGIN * 2 - boxGap * 2) / 3;
  const boxHeight = 52;
  const kpis: Array<{ label: string; value: string }> = [
    { label: 'TOTAL REIMBURSABLE', value: formatCurrency(grandTotal, pack.currency) },
    { label: 'RECEIPTS ATTACHED', value: `${pack.receipts.length}` },
    { label: 'DATE SPAN', value: dateRangeText },
  ];

  kpis.forEach((kpi, idx) => {
    const bx = MARGIN + idx * (boxWidth + boxGap);
    const by = cursorY - boxHeight;
    coverPage.drawRectangle({
      x: bx,
      y: by,
      width: boxWidth,
      height: boxHeight,
      color: panelBg,
      borderColor: hairline,
      borderWidth: 0.75,
    });
    coverPage.drawText(kpi.label, {
      x: bx + 10,
      y: by + boxHeight - 16,
      size: 7.5,
      font: fontMonoBold,
      color: muted,
    });
    coverPage.drawText(truncateText(kpi.value, fontMonoBold, 12, boxWidth - 20), {
      x: bx + 10,
      y: by + 13,
      size: 12,
      font: fontMonoBold,
      color: black,
    });
  });

  cursorY -= boxHeight + 24;

  if (pack.notes.trim()) {
    coverPage.drawText('NOTES', {
      x: MARGIN,
      y: cursorY,
      size: 8.5,
      font: fontMonoBold,
      color: muted,
    });
    cursorY -= 14;
    coverPage.drawText(
      truncateText(pack.notes.trim(), fontRegular, 9.5, PAGE_WIDTH - MARGIN * 2),
      {
        x: MARGIN,
        y: cursorY,
        size: 9.5,
        font: fontRegular,
        color: black,
      }
    );
    cursorY -= 22;
  }

  coverPage.drawText('CATEGORY TOTALS', {
    x: MARGIN,
    y: cursorY,
    size: 9,
    font: fontMonoBold,
    color: black,
  });
  cursorY -= 12;
  drawHorizontalRule(coverPage, cursorY, black);
  cursorY -= 14;

  coverPage.drawText('CATEGORY', { x: MARGIN, y: cursorY, size: 8, font: fontMonoBold, color: muted });
  coverPage.drawText('RECEIPTS', { x: MARGIN + 230, y: cursorY, size: 8, font: fontMonoBold, color: muted });
  coverPage.drawText('SHARE', { x: MARGIN + 330, y: cursorY, size: 8, font: fontMonoBold, color: muted });
  const totalHdr = 'TOTAL';
  coverPage.drawText(totalHdr, {
    x: PAGE_WIDTH - MARGIN - fontMonoBold.widthOfTextAtSize(totalHdr, 8),
    y: cursorY,
    size: 8,
    font: fontMonoBold,
    color: muted,
  });

  cursorY -= 8;
  drawHorizontalRule(coverPage, cursorY);
  cursorY -= 14;

  for (const row of categoryRows) {
    coverPage.drawText(sanitizeWinAnsi(row.category), {
      x: MARGIN,
      y: cursorY,
      size: 9.5,
      font: fontBold,
      color: black,
    });
    coverPage.drawText(String(row.count), {
      x: MARGIN + 230,
      y: cursorY,
      size: 9.5,
      font: fontMono,
      color: black,
    });
    coverPage.drawText(`${row.sharePercent}%`, {
      x: MARGIN + 330,
      y: cursorY,
      size: 9.5,
      font: fontMono,
      color: muted,
    });
    const amtText = sanitizeWinAnsi(formatCurrency(row.total, pack.currency));
    coverPage.drawText(amtText, {
      x: PAGE_WIDTH - MARGIN - fontMonoBold.widthOfTextAtSize(amtText, 9.5),
      y: cursorY,
      size: 9.5,
      font: fontMonoBold,
      color: black,
    });
    cursorY -= 8;
    drawHorizontalRule(coverPage, cursorY);
    cursorY -= 14;
  }

  cursorY -= 12;
  coverPage.drawText('RECEIPT INDEX', {
    x: MARGIN,
    y: cursorY,
    size: 9,
    font: fontMonoBold,
    color: black,
  });
  cursorY -= 12;
  drawHorizontalRule(coverPage, cursorY, black);
  cursorY -= 14;

  const drawIndexHeader = (page: PDFPage, y: number) => {
    page.drawText('#', { x: MARGIN, y, size: 8, font: fontMonoBold, color: muted });
    page.drawText('DATE', { x: MARGIN + 28, y, size: 8, font: fontMonoBold, color: muted });
    page.drawText('MERCHANT', { x: MARGIN + 106, y, size: 8, font: fontMonoBold, color: muted });
    page.drawText('CATEGORY', { x: MARGIN + 305, y, size: 8, font: fontMonoBold, color: muted });
    const amtHdr = 'AMOUNT';
    page.drawText(amtHdr, {
      x: PAGE_WIDTH - MARGIN - fontMonoBold.widthOfTextAtSize(amtHdr, 8),
      y,
      size: 8,
      font: fontMonoBold,
      color: muted,
    });
    drawHorizontalRule(page, y - 7);
  };

  drawIndexHeader(coverPage, cursorY);
  cursorY -= 21;

  pack.receipts.forEach((receipt, idx) => {
    if (cursorY < MARGIN + 30) {
      coverPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - MARGIN;
      coverPage.drawText('RECEIPT INDEX (CONTINUED)', {
        x: MARGIN,
        y: cursorY,
        size: 9,
        font: fontMonoBold,
        color: muted,
      });
      cursorY -= 18;
      drawIndexHeader(coverPage, cursorY);
      cursorY -= 21;
    }

    coverPage.drawText(String(idx + 1).padStart(2, '0'), {
      x: MARGIN,
      y: cursorY,
      size: 8.5,
      font: fontMono,
      color: muted,
    });
    coverPage.drawText(sanitizeWinAnsi(receipt.date), {
      x: MARGIN + 28,
      y: cursorY,
      size: 8.5,
      font: fontMono,
      color: black,
    });
    coverPage.drawText(
      truncateText(receipt.merchant.trim() || 'Receipt', fontRegular, 9, 190),
      {
        x: MARGIN + 106,
        y: cursorY,
        size: 9,
        font: fontRegular,
        color: black,
      }
    );
    coverPage.drawText(sanitizeWinAnsi(receipt.category), {
      x: MARGIN + 305,
      y: cursorY,
      size: 8.5,
      font: fontMono,
      color: muted,
    });
    const rowAmt = sanitizeWinAnsi(formatCurrency(receipt.amount, pack.currency));
    coverPage.drawText(rowAmt, {
      x: PAGE_WIDTH - MARGIN - fontMonoBold.widthOfTextAtSize(rowAmt, 9),
      y: cursorY,
      size: 9,
      font: fontMonoBold,
      color: black,
    });

    cursorY -= 7;
    drawHorizontalRule(coverPage, cursorY);
    cursorY -= 14;
  });

  for (let i = 0; i < pack.receipts.length; i += 1) {
    const receipt = pack.receipts[i];
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const headerTop = PAGE_HEIGHT - MARGIN;

    page.drawRectangle({
      x: MARGIN,
      y: headerTop - 48,
      width: PAGE_WIDTH - MARGIN * 2,
      height: 48,
      color: panelBg,
      borderColor: hairline,
      borderWidth: 0.75,
    });

    const tag = `RECEIPT ${String(i + 1).padStart(2, '0')} OF ${String(pack.receipts.length).padStart(2, '0')}`;
    page.drawText(tag, {
      x: MARGIN + 12,
      y: headerTop - 16,
      size: 8,
      font: fontMonoBold,
      color: muted,
    });

    const amountText = sanitizeWinAnsi(formatCurrency(receipt.amount, pack.currency));
    page.drawText(amountText, {
      x: PAGE_WIDTH - MARGIN - 12 - fontMonoBold.widthOfTextAtSize(amountText, 12),
      y: headerTop - 20,
      size: 12,
      font: fontMonoBold,
      color: black,
    });

    page.drawText(
      truncateText(
        `${receipt.merchant.trim() || 'Receipt'}  |  ${receipt.date}  |  ${receipt.category}`,
        fontBold,
        10.5,
        PAGE_WIDTH - MARGIN * 2 - 130
      ),
      {
        x: MARGIN + 12,
        y: headerTop - 36,
        size: 10.5,
        font: fontBold,
        color: black,
      }
    );

    const frameTop = headerTop - 62;
    const frameBottom = MARGIN + 24;
    const maxW = PAGE_WIDTH - MARGIN * 2;
    const maxH = frameTop - frameBottom;

    const decoded = receipt.imageDataUrl ? decodeDataUrlBytes(receipt.imageDataUrl) : null;
    if (decoded) {
      const embedded = decoded.mime.includes('png')
        ? await pdfDoc.embedPng(decoded.bytes)
        : await pdfDoc.embedJpg(decoded.bytes);
      const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const drawX = MARGIN + (maxW - drawW) / 2;
      const drawY = frameBottom + (maxH - drawH) / 2;

      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });

      page.drawRectangle({
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
        borderColor: hairline,
        borderWidth: 0.75,
      });
    } else {
      page.drawRectangle({
        x: MARGIN,
        y: frameTop - 90,
        width: maxW,
        height: 90,
        borderColor: hairline,
        borderWidth: 0.75,
      });
      page.drawText('No receipt image attached for this expense entry.', {
        x: MARGIN + 16,
        y: frameTop - 48,
        size: 10,
        font: fontRegular,
        color: muted,
      });
    }

    if (receipt.notes.trim()) {
      page.drawText(
        truncateText(`Note: ${receipt.notes.trim()}`, fontRegular, 8.5, maxW),
        {
          x: MARGIN,
          y: MARGIN + 6,
          size: 8.5,
          font: fontRegular,
          color: muted,
        }
      );
    }
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}
