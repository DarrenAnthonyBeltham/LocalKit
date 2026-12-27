import {
  DENSITY_LABELS,
  type CompressionDensity,
  type ExtractedStudyDocument,
  type StudyOutlineSection,
} from './types';

function buildSafeBaseFilename(fileName: string): string {
  const stripped = fileName.replace(/\.pdf$/i, '').trim().toLowerCase();
  const slug = stripped.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'study-notes';
}

function triggerBlobDownload(bytes: Uint8Array, mimeType: string, downloadName: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = downloadName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}

export function buildStudyMarkdown(
  doc: ExtractedStudyDocument,
  sections: readonly StudyOutlineSection[],
  density: CompressionDensity
): string {
  const lines: string[] = [];
  lines.push(`# ${doc.title}`);
  lines.push('');
  lines.push(
    `> Source: ${doc.fileName} | ${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'} | Compression: ${DENSITY_LABELS[density]} | Extracted 100% locally`
  );

  if (doc.topTerms.length > 0) {
    lines.push('');
    lines.push(`**Key Concepts:** ${doc.topTerms.join(', ')}`);
  }

  for (const section of sections) {
    lines.push('');
    lines.push(`## ${section.sectionTitle} [p. ${section.pageNumber}]`);
    lines.push('');
    for (const bullet of section.bullets) {
      const citation = bullet.pageNumber !== null ? `[p. ${bullet.pageNumber}]` : '[Custom]';
      const prefix = bullet.kind === 'custom' ? '**[Takeaway]** ' : '';
      lines.push(`- ${prefix}${bullet.text} ${citation}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function downloadMarkdownOutline(
  doc: ExtractedStudyDocument,
  sections: readonly StudyOutlineSection[],
  density: CompressionDensity
): void {
  const markdown = buildStudyMarkdown(doc, sections, density);
  const bytes = new TextEncoder().encode(markdown);
  const filename = `${buildSafeBaseFilename(doc.fileName)}-study-notes.md`;
  triggerBlobDownload(new Uint8Array(bytes), 'text/markdown;charset=utf-8', filename);
}

export async function exportStudySheetDocx(
  doc: ExtractedStudyDocument,
  sections: readonly StudyOutlineSection[],
  density: CompressionDensity
): Promise<void> {
  const { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } = await import('docx');
  const fontFamily = 'Calibri';
  const children: InstanceType<typeof Paragraph>[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: doc.title,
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
      spacing: { after: 140 },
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
          text: `${doc.fileName}  •  ${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}  •  ${DENSITY_LABELS[density]}  •  LocalKit Study Notes`,
          size: 18,
          font: fontFamily,
          color: '52525B',
        }),
      ],
    })
  );

  if (doc.topTerms.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 40, after: 160 },
        children: [
          new TextRun({
            text: 'Key Concepts: ',
            bold: true,
            size: 20,
            font: fontFamily,
            color: '18181B',
          }),
          new TextRun({
            text: doc.topTerms.join(' • '),
            size: 20,
            font: fontFamily,
            color: '3F3F46',
          }),
        ],
      })
    );
  }

  for (const section of sections) {
    children.push(
      new Paragraph({
        spacing: { before: 160, after: 80 },
        border: {
          bottom: {
            color: 'E4E4E7',
            size: 4,
            style: BorderStyle.SINGLE,
            space: 3,
          },
        },
        children: [
          new TextRun({
            text: `${section.sectionTitle} `,
            bold: true,
            size: 23,
            font: fontFamily,
            color: '09090B',
          }),
          new TextRun({
            text: `[p. ${section.pageNumber}]`,
            bold: true,
            size: 19,
            font: 'Consolas',
            color: '4F46E5',
          }),
        ],
      })
    );

    for (const bullet of section.bullets) {
      const citation = bullet.pageNumber !== null ? ` [p. ${bullet.pageNumber}]` : ' [Custom]';
      const isDef = bullet.signals.includes('definition');
      const runs: InstanceType<typeof TextRun>[] = [];

      if (bullet.kind === 'custom') {
        runs.push(
          new TextRun({
            text: '[Takeaway] ',
            bold: true,
            size: 20,
            font: fontFamily,
            color: '4F46E5',
          })
        );
      } else if (isDef) {
        runs.push(
          new TextRun({
            text: '[Definition] ',
            bold: true,
            size: 20,
            font: fontFamily,
            color: '18181B',
          })
        );
      }

      runs.push(
        new TextRun({
          text: bullet.text,
          size: 20,
          font: fontFamily,
          color: '18181B',
        })
      );

      runs.push(
        new TextRun({
          text: citation,
          bold: true,
          size: 18,
          font: 'Consolas',
          color: '52525B',
        })
      );

      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 70, line: 260 },
          children: runs,
        })
      );
    }
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: {
              top: 900,
              right: 900,
              bottom: 900,
              left: 900,
            },
          },
        },
        children,
      },
    ],
  });

  const arrayBuffer = await Packer.toArrayBuffer(wordDoc);
  const bytes = new Uint8Array(arrayBuffer);
  const filename = `${buildSafeBaseFilename(doc.fileName)}-study-sheet.docx`;
  triggerBlobDownload(
    new Uint8Array(bytes),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    filename
  );
}
