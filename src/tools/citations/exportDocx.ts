import {
  AlignmentType,
  Document,
  LineRuleType,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { formatCitation, sortSources } from './formatter';
import {
  CITATION_STYLE_OPTIONS,
  type CitationSource,
  type CitationStyle,
} from './types';

function getDocumentHeading(style: CitationStyle): string {
  return CITATION_STYLE_OPTIONS.find((item) => item.value === style)?.heading || 'References';
}

export async function exportCitationsDocx(
  sources: CitationSource[],
  style: CitationStyle
): Promise<void> {
  const sorted = sortSources(sources, style, 'az');
  const heading = getDocumentHeading(style);
  const fontFamily = 'Times New Roman';

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: {
        before: 0,
        after: 240,
        line: 480,
        lineRule: LineRuleType.AUTO,
      },
      children: [
        new TextRun({
          text: heading,
          bold: true,
          size: 24,
          font: fontFamily,
          color: '09090B',
        }),
      ],
    }),
  ];

  for (const source of sorted) {
    const formatted = formatCitation(source, style);
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: {
          left: 720,
          hanging: 720,
        },
        spacing: {
          before: 0,
          after: 0,
          line: 480,
          lineRule: LineRuleType.AUTO,
        },
        children: formatted.bibliography.map(
          (seg) =>
            new TextRun({
              text: seg.text,
              italics: Boolean(seg.italic),
              size: 24,
              font: fontFamily,
              color: '09090B',
            })
        ),
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: {
              top: 1440,
              right: 1440,
              bottom: 1440,
              left: 1440,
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
    anchor.download = `${heading.toLowerCase().replace(/\s+/g, '-')}-${style}.docx`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}
