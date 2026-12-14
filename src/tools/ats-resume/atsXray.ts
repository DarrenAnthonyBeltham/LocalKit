import { SECTION_LABELS, type ResumeData, type ResumeSectionKey } from './types';

export interface AtsParseCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn';
  detail: string;
}

export interface AtsXrayReport {
  plainText: string;
  activeSections: ResumeSectionKey[];
  wordCount: number;
  charCount: number;
  lineCount: number;
  checks: AtsParseCheck[];
}

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_OR_PHONE_PATTERN = /(?:https?:\/\/|linkedin\.com|github\.com|\+?\d[\d\s().-]{6,})/i;

export function buildAtsXrayReport(resume: ResumeData): AtsXrayReport {
  const lines: string[] = [];
  const activeSections: ResumeSectionKey[] = [];

  const fullName = resume.fullName.trim();
  const contact = resume.contact.trim();

  lines.push(fullName ? fullName.toUpperCase() : 'UNTITLED CANDIDATE');
  if (contact) {
    lines.push(contact);
  }

  for (const section of resume.sectionOrder) {
    if (!resume.visibleSections[section]) continue;

    if (section === 'summary') {
      const summary = resume.summary.trim();
      if (!summary) continue;
      activeSections.push('summary');
      lines.push('');
      lines.push(SECTION_LABELS.summary.toUpperCase());
      lines.push(summary);
      continue;
    }

    if (section === 'experience') {
      const items = resume.experience.filter(
        (entry) =>
          entry.role.trim() ||
          entry.company.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );
      if (items.length === 0) continue;
      activeSections.push('experience');
      lines.push('');
      lines.push(SECTION_LABELS.experience.toUpperCase());
      for (const entry of items) {
        const header = [
          [entry.role.trim(), entry.company.trim()].filter(Boolean).join(' - '),
          entry.location.trim(),
          entry.dateRange.trim(),
        ]
          .filter(Boolean)
          .join(' | ');
        if (header) lines.push(header);
        for (const bullet of entry.bullets) {
          const clean = bullet.trim();
          if (clean) lines.push(`- ${clean}`);
        }
      }
      continue;
    }

    if (section === 'projects') {
      const items = resume.projects.filter(
        (entry) =>
          entry.name.trim() ||
          entry.role.trim() ||
          entry.dateRange.trim() ||
          entry.link.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );
      if (items.length === 0) continue;
      activeSections.push('projects');
      lines.push('');
      lines.push(SECTION_LABELS.projects.toUpperCase());
      for (const entry of items) {
        const header = [
          [entry.name.trim(), entry.role.trim()].filter(Boolean).join(' - '),
          entry.link.trim(),
          entry.dateRange.trim(),
        ]
          .filter(Boolean)
          .join(' | ');
        if (header) lines.push(header);
        for (const bullet of entry.bullets) {
          const clean = bullet.trim();
          if (clean) lines.push(`- ${clean}`);
        }
      }
      continue;
    }

    if (section === 'education') {
      const items = resume.education.filter(
        (entry) =>
          entry.degree.trim() ||
          entry.institution.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.details.trim()
      );
      if (items.length === 0) continue;
      activeSections.push('education');
      lines.push('');
      lines.push(SECTION_LABELS.education.toUpperCase());
      for (const entry of items) {
        const header = [
          [entry.degree.trim(), entry.institution.trim()].filter(Boolean).join(' - '),
          entry.location.trim(),
          entry.dateRange.trim(),
        ]
          .filter(Boolean)
          .join(' | ');
        if (header) lines.push(header);
        if (entry.details.trim()) {
          lines.push(entry.details.trim());
        }
      }
      continue;
    }

    if (section === 'skills') {
      const skills = resume.skills.trim();
      if (!skills) continue;
      activeSections.push('skills');
      lines.push('');
      lines.push(SECTION_LABELS.skills.toUpperCase());
      lines.push(skills);
    }
  }

  const plainText = lines.join('\n');
  const words = plainText.trim() ? plainText.trim().split(/\s+/) : [];
  const wordCount = words.length;
  const charCount = plainText.length;
  const lineCount = lines.length;

  const hasEmail = EMAIL_PATTERN.test(contact);
  const hasSecondaryContact = URL_OR_PHONE_PATTERN.test(contact);
  const hasCoreSections =
    activeSections.includes('experience') || activeSections.includes('projects');

  const checks: AtsParseCheck[] = [
    {
      id: 'linear-dom',
      label: 'Single-column linear stream',
      status: 'pass',
      detail: 'Zero tables, text boxes, or multi-column reading traps.',
    },
    {
      id: 'contact-email',
      label: 'Contact extraction',
      status: hasEmail ? 'pass' : 'warn',
      detail: hasEmail
        ? hasSecondaryContact
          ? 'Email and profile/phone token detected in header.'
          : 'Email detected in header line.'
        : 'No email address detected in Contact Line.',
    },
    {
      id: 'section-headings',
      label: 'Standard ATS headings',
      status: activeSections.length >= 3 && hasCoreSections ? 'pass' : 'warn',
      detail:
        activeSections.length > 0
          ? `Order: ${activeSections.map((s) => SECTION_LABELS[s]).join(' → ')}`
          : 'Enable at least one content section.',
    },
    {
      id: 'word-budget',
      label: 'Word count budget',
      status: wordCount >= 120 && wordCount <= 850 ? 'pass' : 'warn',
      detail:
        wordCount < 120
          ? `${wordCount} words — consider adding more role detail.`
          : wordCount > 850
            ? `${wordCount} words — may spill onto a second page.`
            : `${wordCount} words — optimal 1-page ATS scan range.`,
    },
  ];

  return {
    plainText,
    activeSections,
    wordCount,
    charCount,
    lineCount,
    checks,
  };
}
