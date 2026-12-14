import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TabStopPosition,
  TabStopType,
  TextRun,
} from 'docx';
import {
  DEFAULT_LAYOUT_SETTINGS,
  type ResumeData,
  type ResumeDensity,
  type ResumeFont,
  type ResumeLayoutSettings,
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
    headingBefore: number;
    headingAfter: number;
    entryGap: number;
    bulletAfter: number;
    lineSpacing: number;
    bodySize: number;
    bulletSize: number;
  }
> = {
  compact: {
    marginTwips: 720,
    headingBefore: 160,
    headingAfter: 70,
    entryGap: 100,
    bulletAfter: 25,
    lineSpacing: 240,
    bodySize: 19,
    bulletSize: 19,
  },
  balanced: {
    marginTwips: 936,
    headingBefore: 220,
    headingAfter: 100,
    entryGap: 140,
    bulletAfter: 40,
    lineSpacing: 268,
    bodySize: 21,
    bulletSize: 20,
  },
  airy: {
    marginTwips: 1152,
    headingBefore: 280,
    headingAfter: 120,
    entryGap: 180,
    bulletAfter: 60,
    lineSpacing: 296,
    bodySize: 22,
    bulletSize: 21,
  },
};

function buildSectionHeading(title: string, fontFamily: string, before: number, after: number): Paragraph {
  return new Paragraph({
    keepNext: true,
    spacing: { before, after },
    border: {
      bottom: {
        color: 'A1A1AA',
        size: 6,
        style: BorderStyle.SINGLE,
        space: 4,
      },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        size: 22,
        font: fontFamily,
        color: '18181B',
      }),
    ],
  });
}

function buildSafeFilename(fullName: string): string {
  const slug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'ats-resume'}-resume.docx`;
}

export async function exportResumeDocx(
  resume: ResumeData,
  layout: ResumeLayoutSettings = DEFAULT_LAYOUT_SETTINGS
): Promise<void> {
  const fontFamily = FONT_MAP[layout.font] ?? 'Calibri';
  const metrics = DENSITY_SCALE[layout.density] ?? DENSITY_SCALE.balanced;
  const pageSize =
    layout.paperSize === 'letter'
      ? { width: 12240, height: 15840 }
      : { width: 11906, height: 16838 };

  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: (resume.fullName.trim() || 'Untitled Candidate').toUpperCase(),
          bold: true,
          size: 34,
          font: fontFamily,
          color: '09090B',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 150 },
      border: {
        bottom: {
          color: '18181B',
          size: 12,
          style: BorderStyle.SINGLE,
          space: 6,
        },
      },
      children: [
        new TextRun({
          text: resume.contact.trim(),
          size: 19,
          font: fontFamily,
          color: '3F3F46',
        }),
      ],
    })
  );

  for (const section of resume.sectionOrder) {
    if (!resume.visibleSections[section]) continue;

    if (section === 'summary' && resume.summary.trim()) {
      children.push(buildSectionHeading('Summary', fontFamily, metrics.headingBefore, metrics.headingAfter));
      children.push(
        new Paragraph({
          spacing: { after: 100, line: metrics.lineSpacing },
          children: [
            new TextRun({
              text: resume.summary.trim(),
              size: metrics.bodySize,
              font: fontFamily,
              color: '18181B',
            }),
          ],
        })
      );
      continue;
    }

    if (section === 'experience') {
      const nonEmptyExperience = resume.experience.filter(
        (entry) =>
          entry.role.trim() ||
          entry.company.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );

      if (nonEmptyExperience.length > 0) {
        children.push(buildSectionHeading('Experience', fontFamily, metrics.headingBefore, metrics.headingAfter));
        nonEmptyExperience.forEach((entry, index) => {
          const titleRuns: TextRun[] = [];
          if (entry.role.trim()) {
            titleRuns.push(
              new TextRun({
                text: entry.role.trim(),
                bold: true,
                size: metrics.bodySize,
                font: fontFamily,
                color: '09090B',
              })
            );
          }
          if (entry.company.trim()) {
            titleRuns.push(
              new TextRun({
                text: entry.role.trim() ? ` — ${entry.company.trim()}` : entry.company.trim(),
                bold: !entry.role.trim(),
                size: metrics.bodySize,
                font: fontFamily,
                color: '27272A',
              })
            );
          }
          if (entry.location.trim()) {
            titleRuns.push(
              new TextRun({
                text: ` | ${entry.location.trim()}`,
                italics: true,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '52525B',
              })
            );
          }
          if (entry.dateRange.trim()) {
            titleRuns.push(
              new TextRun({
                text: `\t${entry.dateRange.trim()}`,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '3F3F46',
              })
            );
          }

          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: index === 0 ? 40 : metrics.entryGap, after: 40 },
              tabStops: [
                {
                  type: TabStopType.RIGHT,
                  position: TabStopPosition.MAX,
                },
              ],
              children: titleRuns,
            })
          );

          const cleanBullets = entry.bullets.map((b) => b.trim()).filter(Boolean);
          for (const bullet of cleanBullets) {
            children.push(
              new Paragraph({
                bullet: { level: 0 },
                spacing: { after: metrics.bulletAfter, line: metrics.lineSpacing },
                children: [
                  new TextRun({
                    text: bullet,
                    size: metrics.bulletSize,
                    font: fontFamily,
                    color: '18181B',
                  }),
                ],
              })
            );
          }
        });
      }
      continue;
    }

    if (section === 'projects') {
      const nonEmptyProjects = resume.projects.filter(
        (entry) =>
          entry.name.trim() ||
          entry.role.trim() ||
          entry.dateRange.trim() ||
          entry.link.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );

      if (nonEmptyProjects.length > 0) {
        children.push(buildSectionHeading('Projects', fontFamily, metrics.headingBefore, metrics.headingAfter));
        nonEmptyProjects.forEach((entry, index) => {
          const titleRuns: TextRun[] = [];
          if (entry.name.trim()) {
            titleRuns.push(
              new TextRun({
                text: entry.name.trim(),
                bold: true,
                size: metrics.bodySize,
                font: fontFamily,
                color: '09090B',
              })
            );
          }
          if (entry.role.trim()) {
            titleRuns.push(
              new TextRun({
                text: entry.name.trim() ? ` — ${entry.role.trim()}` : entry.role.trim(),
                bold: !entry.name.trim(),
                size: metrics.bodySize,
                font: fontFamily,
                color: '27272A',
              })
            );
          }
          if (entry.link.trim()) {
            titleRuns.push(
              new TextRun({
                text: ` | ${entry.link.trim()}`,
                italics: true,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '52525B',
              })
            );
          }
          if (entry.dateRange.trim()) {
            titleRuns.push(
              new TextRun({
                text: `\t${entry.dateRange.trim()}`,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '3F3F46',
              })
            );
          }

          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: index === 0 ? 40 : metrics.entryGap, after: 40 },
              tabStops: [
                {
                  type: TabStopType.RIGHT,
                  position: TabStopPosition.MAX,
                },
              ],
              children: titleRuns,
            })
          );

          const cleanBullets = entry.bullets.map((b) => b.trim()).filter(Boolean);
          for (const bullet of cleanBullets) {
            children.push(
              new Paragraph({
                bullet: { level: 0 },
                spacing: { after: metrics.bulletAfter, line: metrics.lineSpacing },
                children: [
                  new TextRun({
                    text: bullet,
                    size: metrics.bulletSize,
                    font: fontFamily,
                    color: '18181B',
                  }),
                ],
              })
            );
          }
        });
      }
      continue;
    }

    if (section === 'education') {
      const nonEmptyEducation = resume.education.filter(
        (entry) =>
          entry.degree.trim() ||
          entry.institution.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.details.trim()
      );

      if (nonEmptyEducation.length > 0) {
        children.push(buildSectionHeading('Education', fontFamily, metrics.headingBefore, metrics.headingAfter));
        nonEmptyEducation.forEach((entry, index) => {
          const eduRuns: TextRun[] = [];
          if (entry.degree.trim()) {
            eduRuns.push(
              new TextRun({
                text: entry.degree.trim(),
                bold: true,
                size: metrics.bodySize,
                font: fontFamily,
                color: '09090B',
              })
            );
          }
          if (entry.institution.trim()) {
            eduRuns.push(
              new TextRun({
                text: entry.degree.trim() ? ` — ${entry.institution.trim()}` : entry.institution.trim(),
                bold: !entry.degree.trim(),
                size: metrics.bodySize,
                font: fontFamily,
                color: '27272A',
              })
            );
          }
          if (entry.location.trim()) {
            eduRuns.push(
              new TextRun({
                text: ` | ${entry.location.trim()}`,
                italics: true,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '52525B',
              })
            );
          }
          if (entry.dateRange.trim()) {
            eduRuns.push(
              new TextRun({
                text: `\t${entry.dateRange.trim()}`,
                size: metrics.bulletSize,
                font: fontFamily,
                color: '3F3F46',
              })
            );
          }

          children.push(
            new Paragraph({
              keepNext: Boolean(entry.details.trim()),
              spacing: { before: index === 0 ? 40 : Math.max(90, metrics.entryGap - 20), after: entry.details.trim() ? 30 : 60 },
              tabStops: [
                {
                  type: TabStopType.RIGHT,
                  position: TabStopPosition.MAX,
                },
              ],
              children: eduRuns,
            })
          );

          if (entry.details.trim()) {
            children.push(
              new Paragraph({
                spacing: { after: 60, line: metrics.lineSpacing },
                children: [
                  new TextRun({
                    text: entry.details.trim(),
                    size: metrics.bulletSize,
                    font: fontFamily,
                    color: '3F3F46',
                  }),
                ],
              })
            );
          }
        });
      }
      continue;
    }

    if (section === 'skills' && resume.skills.trim()) {
      children.push(buildSectionHeading('Skills', fontFamily, metrics.headingBefore, metrics.headingAfter));
      children.push(
        new Paragraph({
          spacing: { after: 80, line: metrics.lineSpacing },
          children: [
            new TextRun({
              text: resume.skills.trim(),
              size: metrics.bulletSize,
              font: fontFamily,
              color: '18181B',
            }),
          ],
        })
      );
    }
  }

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

  const blob = await Packer.toBlob(doc);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = buildSafeFilename(resume.fullName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}
