import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { generateQrPngBytes } from './qrRenderer';
import type { PdfSheetConfig, QrStyleConfig, VCardContact } from './types';
import { buildVCard30, displayUrl } from './vcard';

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\xFF]/g, '?');
}

function truncateText(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const safe = sanitizeWinAnsi(text.trim());
  if (!safe) return '';
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let trimmed = safe;
  while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}...`, size) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

export async function generateContactCardSheetPdfBlob(
  contact: VCardContact,
  style: QrStyleConfig,
  sheet: PdfSheetConfig,
  isPro: boolean
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = sheet.paperSize === 'letter' ? 612 : 595.28;
  const pageHeight = sheet.paperSize === 'letter' ? 792 : 841.89;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const cols = 2;
  const rows = sheet.cardsPerSheet === 8 ? 4 : 5;
  const cardWidth = 242;
  const cardHeight = rows === 4 ? 154 : 138;
  const gapX = 18;
  const gapY = rows === 4 ? 14 : 10;

  const gridWidth = cols * cardWidth + (cols - 1) * gapX;
  const gridHeight = rows * cardHeight + (rows - 1) * gapY;
  const startX = (pageWidth - gridWidth) / 2;
  const topY = pageHeight - (pageHeight - gridHeight) / 2;

  const payload = buildVCard30(contact);
  const qrBytes = await generateQrPngBytes(payload, style, isPro, 720);
  const qrImage = await pdfDoc.embedPng(new Uint8Array(qrBytes));

  const isDarkCard = sheet.cardFinish === 'dark';
  const cardBg = isDarkCard ? rgb(0.05, 0.05, 0.06) : rgb(1, 1, 1);
  const primaryText = isDarkCard ? rgb(0.98, 0.98, 0.98) : rgb(0.04, 0.04, 0.05);
  const secondaryText = isDarkCard ? rgb(0.68, 0.68, 0.72) : rgb(0.35, 0.35, 0.4);
  const borderCol = isDarkCard ? rgb(0.22, 0.22, 0.25) : rgb(0.84, 0.84, 0.87);
  const ruleCol = isDarkCard ? rgb(0.2, 0.2, 0.23) : rgb(0.88, 0.88, 0.9);
  const cropCol = rgb(0.58, 0.58, 0.62);

  const headerLabel = `${sheet.paperSize.toUpperCase()} PRINT SHEET  |  ${cols * rows} CARDS  |  VCARD 3.0`;
  page.drawText(headerLabel, {
    x: startX,
    y: topY + 12,
    size: 7,
    font: fontMono,
    color: cropCol,
  });

  const displayName = contact.fullName.trim() || 'LocalKit Contact';
  const roleParts = [contact.jobTitle.trim(), contact.company.trim()].filter(Boolean);
  const roleLine = roleParts.join(' • ');

  const detailLines = [
    contact.phone.trim(),
    contact.email.trim(),
    contact.website.trim() ? displayUrl(contact.website) : '',
    contact.socialUrl.trim() ? displayUrl(contact.socialUrl) : '',
    contact.address.trim(),
  ].filter(Boolean);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cardX = startX + col * (cardWidth + gapX);
      const cardBottomY = topY - (row + 1) * cardHeight - row * gapY;

      page.drawRectangle({
        x: cardX,
        y: cardBottomY,
        width: cardWidth,
        height: cardHeight,
        color: cardBg,
        borderColor: borderCol,
        borderWidth: 0.75,
      });

      if (sheet.showCutMarks) {
        const markLen = 6;
        const offset = 2;
        const left = cardX;
        const right = cardX + cardWidth;
        const bottom = cardBottomY;
        const top = cardBottomY + cardHeight;

        const segments: Array<[number, number, number, number]> = [
          [left - offset - markLen, top, left - offset, top],
          [left, top + offset, left, top + offset + markLen],
          [right + offset, top, right + offset + markLen, top],
          [right, top + offset, right, top + offset + markLen],
          [left - offset - markLen, bottom, left - offset, bottom],
          [left, bottom - offset - markLen, left, bottom - offset],
          [right + offset, bottom, right + offset + markLen, bottom],
          [right, bottom - offset - markLen, right, bottom - offset],
        ];

        for (const [x1, y1, x2, y2] of segments) {
          page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: 0.5,
            color: cropCol,
          });
        }
      }

      const pad = 13;
      const qrSize = rows === 4 ? 78 : 72;
      const qrX = cardX + cardWidth - pad - qrSize;
      const qrY = cardBottomY + (cardHeight - qrSize) / 2 + 3;

      if (isDarkCard) {
        page.drawRectangle({
          x: qrX - 3,
          y: qrY - 3,
          width: qrSize + 6,
          height: qrSize + 6,
          color: rgb(1, 1, 1),
        });
      }

      page.drawImage(qrImage, {
        x: qrX,
        y: qrY,
        width: qrSize,
        height: qrSize,
      });

      page.drawText('SCAN VCARD', {
        x: qrX + (qrSize - fontMono.widthOfTextAtSize('SCAN VCARD', 5.5)) / 2,
        y: qrY - 10,
        size: 5.5,
        font: fontMono,
        color: secondaryText,
      });

      const textMaxW = cardWidth - pad * 2 - qrSize - 12;
      let cursorY = cardBottomY + cardHeight - pad - 10;

      page.drawText(truncateText(displayName, fontBold, 11.5, textMaxW), {
        x: cardX + pad,
        y: cursorY,
        size: 11.5,
        font: fontBold,
        color: primaryText,
      });

      if (roleLine) {
        cursorY -= 12;
        page.drawText(truncateText(roleLine, fontRegular, 7.5, textMaxW), {
          x: cardX + pad,
          y: cursorY,
          size: 7.5,
          font: fontRegular,
          color: secondaryText,
        });
      }

      cursorY -= 8;
      page.drawLine({
        start: { x: cardX + pad, y: cursorY },
        end: { x: cardX + pad + textMaxW, y: cursorY },
        thickness: 0.5,
        color: ruleCol,
      });

      cursorY -= 11;
      const maxDetails = rows === 4 ? 5 : 4;
      for (const line of detailLines.slice(0, maxDetails)) {
        page.drawText(truncateText(line, fontMono, 6.8, textMaxW), {
          x: cardX + pad,
          y: cursorY,
          size: 6.8,
          font: fontMono,
          color: primaryText,
        });
        cursorY -= 10.5;
      }

      if (contact.bioNote.trim() && cursorY > cardBottomY + pad + 4) {
        page.drawText(truncateText(contact.bioNote.trim(), fontRegular, 6.5, textMaxW), {
          x: cardX + pad,
          y: cardBottomY + pad,
          size: 6.5,
          font: fontRegular,
          color: secondaryText,
        });
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}
