import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  degrees,
  rgb,
  type PDFImage,
} from 'pdf-lib';
import { computeFittedTextLayout } from './textLayout';
import {
  getFieldValueKey,
  type DetectedFormField,
  type FieldValueMap,
  type ImageAsset,
} from './types';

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

export async function buildFilledFormPdf(
  sourceBytes: Uint8Array,
  fields: DetectedFormField[],
  values: FieldValueMap,
  imageAssets: Map<string, ImageAsset>,
  options: { flatten: boolean }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.05, 0.05, 0.08);

  const acroFields = fields.filter((f) => f.source === 'acroform' && f.acroName);
  if (acroFields.length > 0) {
    const form = doc.getForm();
    const appliedAcroNames = new Set<string>();

    for (const field of acroFields) {
      const acroName = field.acroName;
      if (!acroName || appliedAcroNames.has(acroName)) continue;
      appliedAcroNames.add(acroName);

      const valKey = getFieldValueKey(field);
      const rawVal = values[valKey];

      try {
        const pdfField = form.getField(acroName);
        if (pdfField instanceof PDFTextField) {
          pdfField.setText(typeof rawVal === 'string' ? rawVal : '');
        } else if (pdfField instanceof PDFCheckBox) {
          if (Boolean(rawVal)) {
            pdfField.check();
          } else {
            pdfField.uncheck();
          }
        } else if (pdfField instanceof PDFRadioGroup) {
          if (typeof rawVal === 'string' && rawVal.trim()) {
            const validOpts = pdfField.getOptions();
            if (validOpts.includes(rawVal)) {
              pdfField.select(rawVal);
            }
          }
        } else if (pdfField instanceof PDFDropdown || pdfField instanceof PDFOptionList) {
          if (typeof rawVal === 'string' && rawVal.trim()) {
            const validOpts = pdfField.getOptions();
            if (validOpts.includes(rawVal)) {
              pdfField.select(rawVal);
            }
          }
        }
      } catch {}
    }

    try {
      form.updateFieldAppearances(fontRegular);
      if (options.flatten) {
        form.flatten();
      }
    } catch {}
  }

  const overlayFields = fields.filter((f) => f.source !== 'acroform');
  const pages = doc.getPages();
  const embeddedImages = new Map<string, PDFImage>();

  for (const field of overlayFields) {
    const page = pages[field.pageIndex];
    if (!page) continue;

    const { width: unrotW, height: unrotH } = page.getSize();
    const totalRot = ((page.getRotation().angle % 360) + 360) % 360;
    const visW = totalRot === 90 || totalRot === 270 ? unrotH : unrotW;
    const visH = totalRot === 90 || totalRot === 270 ? unrotW : unrotH;
    const drawRot = totalRot === 270 ? -90 : totalRot;

    const u = field.x * visW;
    const v = field.y * visH;
    const vw = field.w * visW;
    const vh = field.h * visH;

    const valKey = getFieldValueKey(field);
    const val = values[valKey];

    if (field.kind === 'checkbox') {
      if (!Boolean(val)) continue;
      const thickness = Math.max(1.6, Math.min(vw, vh) * 0.14);
      const p1 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.18, v + vh * 0.54);
      const p2 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.42, v + vh * 0.78);
      const p3 = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw * 0.84, v + vh * 0.22);
      page.drawLine({ start: p1, end: p2, thickness, color: ink });
      page.drawLine({ start: p2, end: p3, thickness, color: ink });
      continue;
    }

    if (field.kind === 'radio') {
      if (typeof val !== 'string' || val !== field.radioValue) continue;
      const center = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + vw / 2, v + vh / 2);
      page.drawCircle({
        x: center.x,
        y: center.y,
        size: Math.max(2.5, Math.min(vw, vh) * 0.28),
        color: ink,
      });
      continue;
    }

    if (field.kind === 'signature' || field.kind === 'image') {
      const assetId = typeof val === 'string' ? val : '';
      if (!assetId) continue;
      let embedded = embeddedImages.get(assetId);
      if (!embedded) {
        const asset = imageAssets.get(assetId);
        if (!asset) continue;
        embedded =
          asset.format === 'jpg'
            ? await doc.embedJpg(asset.bytes)
            : await doc.embedPng(asset.bytes);
        embeddedImages.set(assetId, embedded);
      }

      if (field.kind === 'image') {
        const bgPt = mapVisualPointToPdf(unrotW, unrotH, totalRot, u, v + vh);
        page.drawRectangle({
          x: bgPt.x,
          y: bgPt.y,
          width: vw,
          height: vh,
          color: rgb(1, 1, 1),
          rotate: degrees(drawRot),
        });
      }

      if (field.kind === 'image' && (field.imageFit ?? 'cover') === 'contain') {
        const imgAspect = embedded.width / Math.max(1, embedded.height);
        const boxAspect = vw / Math.max(1, vh);
        const drawW = imgAspect > boxAspect ? vw : vh * imgAspect;
        const drawH = imgAspect > boxAspect ? vw / imgAspect : vh;
        const drawU = u + (vw - drawW) / 2;
        const drawV = v + (vh - drawH) / 2;
        const pt = mapVisualPointToPdf(unrotW, unrotH, totalRot, drawU, drawV + drawH);
        page.drawImage(embedded, {
          x: pt.x,
          y: pt.y,
          width: drawW,
          height: drawH,
          rotate: degrees(drawRot),
        });
      } else {
        const pt = mapVisualPointToPdf(unrotW, unrotH, totalRot, u, v + vh);
        page.drawImage(embedded, {
          x: pt.x,
          y: pt.y,
          width: vw,
          height: vh,
          rotate: degrees(drawRot),
        });
      }
      continue;
    }

    if (field.kind === 'text' || field.kind === 'textarea' || field.kind === 'select') {
      const content = typeof val === 'string' ? val.trim() : '';
      if (!content) continue;
      const layout = computeFittedTextLayout(
        content,
        vw,
        vh,
        (str, size) => fontRegular.widthOfTextAtSize(str, size),
        {
          baseFontSizePt: field.fontSize ?? (field.kind === 'textarea' ? 10.5 : 11),
          minFontSizePt: 6.5,
          autoFit: field.autoFit ?? true,
          multiline: field.kind === 'textarea',
        }
      );

      const align = field.textAlign ?? 'left';
      const maxLines = Math.max(1, Math.floor((vh - 2) / layout.lineHeightPt));

      layout.lines.slice(0, maxLines).forEach((line, lineIdx) => {
        if (!line) return;
        const lineW = fontRegular.widthOfTextAtSize(line, layout.fontSizePt);
        let offsetX = 3;
        if (align === 'center') {
          offsetX = Math.max(3, (vw - lineW) / 2);
        } else if (align === 'right') {
          offsetX = Math.max(3, vw - lineW - 3);
        }

        const baselineV =
          field.kind === 'textarea'
            ? v + 3 + layout.fontSizePt + lineIdx * layout.lineHeightPt
            : v + Math.max(layout.fontSizePt + 1, (vh + layout.fontSizePt * 0.72) / 2);
        const pt = mapVisualPointToPdf(unrotW, unrotH, totalRot, u + offsetX, baselineV);
        page.drawText(line, {
          x: pt.x,
          y: pt.y,
          size: layout.fontSizePt,
          font: fontRegular,
          color: ink,
          rotate: degrees(drawRot),
        });
      });
    }
  }

  const saved = await doc.save();
  return new Uint8Array(saved);
}

export function downloadFilledPdf(bytes: Uint8Array, filename: string): void {
  const safeName = filename.trim().toLowerCase().endsWith('.pdf')
    ? filename.trim()
    : `${filename.trim() || 'filled-form'}.pdf`;
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
