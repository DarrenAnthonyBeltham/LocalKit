import type { ResumeData } from './types';

export const MAX_BULLET_CHARS = 220;

export type BulletIssueCode = 'no-metrics' | 'weak-verb' | 'too-long';

export interface BulletIssue {
  code: BulletIssueCode;
  label: string;
  detail: string;
}

export interface BulletLintResult {
  charCount: number;
  isEmpty: boolean;
  issues: BulletIssue[];
}

export interface ResumeLintSummary {
  totalBullets: number;
  totalWarnings: number;
  bulletsWithWarnings: number;
  noMetricsCount: number;
  weakVerbCount: number;
  tooLongCount: number;
}

const WEAK_OPENER_PATTERNS: readonly { pattern: RegExp; phrase: string }[] = [
  { pattern: /^was\s+responsible\s+for\b/i, phrase: 'Was responsible for' },
  { pattern: /^responsible\s+for\b/i, phrase: 'Responsible for' },
  { pattern: /^duties\s+included?\b/i, phrase: 'Duties included' },
  { pattern: /^tasked\s+with\b/i, phrase: 'Tasked with' },
  { pattern: /^in\s+charge\s+of\b/i, phrase: 'In charge of' },
  { pattern: /^helped\s+(?:with|to)\b/i, phrase: 'Helped with' },
  { pattern: /^helped\b/i, phrase: 'Helped' },
  { pattern: /^worked\s+(?:on|with)\b/i, phrase: 'Worked on' },
  { pattern: /^assisted\s+(?:with|in)\b/i, phrase: 'Assisted with' },
  { pattern: /^assisted\b/i, phrase: 'Assisted' },
  { pattern: /^participated\s+in\b/i, phrase: 'Participated in' },
  { pattern: /^involved\s+in\b/i, phrase: 'Involved in' },
  { pattern: /^dealt\s+with\b/i, phrase: 'Dealt with' },
  { pattern: /^handled\b/i, phrase: 'Handled' },
];

const METRIC_PATTERN = /\d/;

export function lintBullet(rawText: string): BulletLintResult {
  const trimmed = rawText.trim();
  const charCount = trimmed.length;
  if (charCount === 0) {
    return {
      charCount: 0,
      isEmpty: true,
      issues: [],
    };
  }

  const issues: BulletIssue[] = [];

  for (const opener of WEAK_OPENER_PATTERNS) {
    if (opener.pattern.test(trimmed)) {
      issues.push({
        code: 'weak-verb',
        label: 'Weak verb',
        detail: `Starts with "${opener.phrase}". Lead with a concrete action verb.`,
      });
      break;
    }
  }

  if (!METRIC_PATTERN.test(trimmed)) {
    issues.push({
      code: 'no-metrics',
      label: 'No metrics',
      detail: 'Add measurable impact (%, $, count, latency, or scale).',
    });
  }

  if (charCount > MAX_BULLET_CHARS) {
    issues.push({
      code: 'too-long',
      label: `>${MAX_BULLET_CHARS} chars`,
      detail: `${charCount} chars. Trim to <= ${MAX_BULLET_CHARS} chars for scannability.`,
    });
  }

  return {
    charCount,
    isEmpty: false,
    issues,
  };
}

export function lintResumeBullets(resume: ResumeData): ResumeLintSummary {
  let totalBullets = 0;
  let totalWarnings = 0;
  let bulletsWithWarnings = 0;
  let noMetricsCount = 0;
  let weakVerbCount = 0;
  let tooLongCount = 0;

  const groups = [
    ...resume.experience.map((entry) => entry.bullets),
    ...resume.projects.map((entry) => entry.bullets),
  ];

  for (const bullets of groups) {
    for (const bullet of bullets) {
      const result = lintBullet(bullet);
      if (result.isEmpty) continue;
      totalBullets += 1;
      if (result.issues.length > 0) {
        bulletsWithWarnings += 1;
        totalWarnings += result.issues.length;
        for (const issue of result.issues) {
          if (issue.code === 'no-metrics') noMetricsCount += 1;
          if (issue.code === 'weak-verb') weakVerbCount += 1;
          if (issue.code === 'too-long') tooLongCount += 1;
        }
      }
    }
  }

  return {
    totalBullets,
    totalWarnings,
    bulletsWithWarnings,
    noMetricsCount,
    weakVerbCount,
    tooLongCount,
  };
}
