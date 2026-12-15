import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { ResumeDensity, ResumeFont } from '../ats-resume/types';
import { buildSalutation } from './generator';
import {
  buildContactLine,
  DEFAULT_COVER_LETTER_LAYOUT,
  type CoverLetterData,
  type CoverLetterLayoutSettings,
} from './types';

const FONT_MAP: Record<ResumeFont, string> = {
  sans: 'Calibri',
  serif: 'Georgia',
  helvetica: 'Arial',
  mono: 'Consolas',
};

const DENSITY_SCALE: Record<
  ResumeDensity,
  {
    marginTwips: number;
    paragraphAfter: number;
    lineSpacing: number;
    bodySize: number;
    headerAfter: number;
  }
> = {
  compact: {
    marginTwips: 900,
    paragraphAfter: 140,
    lineSpacing: 252,
    bodySize: 20,
    headerAfter: 160,
  },
  balanced: {
    marginTwips: 1152,
    paragraphAfter: 180,
    lineSpacing: 276,
    bodySize: 21,
    headerAfter: 200,
  },
  airy: {
    marginTwips: 1440,
    paragraphAfter: 220,
    lineSpacing: 300,
    bodySize: 22,
    headerAfter: 240,
  },
};

function buildSafeFilename(fullName: string, companyName: string): string {
  const nameSlug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const companySlug = companyName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const prefix = [nameSlug || 'cover-letter', companySlug].filter(Boolean).join('-');
  return `${prefix}-cover-letter.docx`;
}

export async function exportCoverLetterDocx(
  letter: CoverLetterData,
  layout: CoverLetterLayoutSettings = DEFAULT_COVER_LETTER_LAYOUT
): Promise<void> {
  const fontFamily = FONT_MAP[layout.font] ?? 'Calibri';
  const metrics = DENSITY_SCALE[layout.density] ?? DENSITY_SCALE.balanced;
  const pageSize =
    layout.paperSize === 'letter'
      ? { width: 12240, height: 15840 }
      : { width: 11906, height: 16838 };

  const contactLine = buildContactLine(letter);
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: (letter.fullName.trim() || 'Untitled Applicant').toUpperCase(),
          bold: true,
          size: 32,
          font: fontFamily,
          color: '09090B',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: metrics.headerAfter },
      border: {
        bottom: {
          color: '18181B',
          size: 10,
          style: BorderStyle.SINGLE,
          space: 6,
        },
      },
      children: [
        new TextRun({
          text: contactLine,
          size: 19,
          font: fontFamily,
          color: '3F3F46',
        }),
      ],
    })
  );

  if (letter.date.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 80, after: 140 },
        children: [
          new TextRun({
            text: letter.date.trim(),
            size: metrics.bodySize,
            font: fontFamily,
            color: '52525B',
          }),
        ],
      })
    );
  }

  const recipientLines = [
    letter.hiringManager.trim() || 'Hiring Manager',
    letter.companyName.trim(),
    letter.targetRole.trim() ? `Re: Application for ${letter.targetRole.trim()}` : '',
  ].filter(Boolean);

  recipientLines.forEach((line, idx) => {
    const isSubject = line.startsWith('Re:');
    children.push(
      new Paragraph({
        spacing: { after: idx === recipientLines.length - 1 ? 180 : 40 },
        children: [
          new TextRun({
            text: line,
            bold: isSubject || idx === 0,
            size: metrics.bodySize,
            font: fontFamily,
            color: isSubject ? '09090B' : '27272A',
          }),
        ],
      })
    );
  });

  children.push(
    new Paragraph({
      spacing: { after: metrics.paragraphAfter, line: metrics.lineSpacing },
      children: [
        new TextRun({
          text: buildSalutation(letter.hiringManager, letter.tone),
          size: metrics.bodySize,
          font: fontFamily,
          color: '09090B',
        }),
      ],
    })
  );

  const paragraphs = [letter.opening, letter.body, letter.closing]
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    children.push(
      new Paragraph({
        spacing: { after: metrics.paragraphAfter, line: metrics.lineSpacing },
        children: [
          new TextRun({
            text: para,
            size: metrics.bodySize,
            font: fontFamily,
            color: '18181B',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 100, after: 60 },
      children: [
        new TextRun({
          text: letter.signOff.trim() || 'Sincerely,',
          size: metrics.bodySize,
          font: fontFamily,
          color: '18181B',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: letter.fullName.trim() || 'Applicant Name',
          bold: true,
          size: metrics.bodySize,
          font: fontFamily,
          color: '09090B',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: pageSize,
            margin: {
              top: metrics.marginTwips,
              right: metrics.marginTwips,
              bottom: metrics.marginTwips,
              left: metrics.marginTwips,
            },
          },
        },
        children,
      },
    ],
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  const bytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = buildSafeFilename(letter.fullName, letter.companyName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}
