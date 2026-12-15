import {
  DEFAULT_LAYOUT_SETTINGS,
  type PaperSize,
  type ResumeDensity,
  type ResumeFont,
  type ResumeLayoutSettings,
} from '../ats-resume/types';

export type CoverLetterTone = 'Direct' | 'Formal' | 'Startup';

export interface CoverLetterData {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  portfolioUrl: string;
  targetRole: string;
  companyName: string;
  hiringManager: string;
  date: string;
  summary: string;
  skills: string;
  achievements: string[];
  tone: CoverLetterTone;
  opening: string;
  body: string;
  closing: string;
  signOff: string;
}

export interface CoverLetterLayoutSettings {
  paperSize: PaperSize;
  font: ResumeFont;
  density: ResumeDensity;
}

export const TONE_OPTIONS: readonly { value: CoverLetterTone; label: string }[] = [
  { value: 'Direct', label: 'Direct' },
  { value: 'Formal', label: 'Formal' },
  { value: 'Startup', label: 'Startup' },
];

export const DEFAULT_COVER_LETTER_LAYOUT: CoverLetterLayoutSettings = {
  ...DEFAULT_LAYOUT_SETTINGS,
};

export function formatCoverLetterDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function defaultSignOffForTone(tone: CoverLetterTone): string {
  if (tone === 'Formal') return 'Sincerely,';
  if (tone === 'Startup') return 'Best,';
  return 'Best regards,';
}

export const DEFAULT_COVER_LETTER: CoverLetterData = {
  fullName: 'Alex Morgan',
  email: 'alex@example.com',
  phone: '',
  location: 'Jakarta, ID',
  portfolioUrl: 'linkedin.com/in/alexmorgan',
  targetRole: 'Senior Frontend Engineer',
  companyName: 'Acme Studio',
  hiringManager: 'Hiring Manager',
  date: formatCoverLetterDate(),
  summary:
    'Frontend Engineer with 5+ years shipping high-performance TypeScript and React web applications with zero-latency client-side architectures.',
  skills: 'TypeScript, React, Astro, Tailwind CSS, WebAssembly, Cloudflare Workers, IndexedDB, SQL',
  achievements: [
    'Built client-side document workflows reducing server processing costs by 100%.',
    'Improved Core Web Vitals LCP from 3.4s to 0.9s using Astro islands and Web Workers.',
    'Architected design system primitives in React, TypeScript, and Tailwind CSS adopted across 14 product surfaces.',
  ],
  tone: 'Direct',
  opening:
    'I am applying for the Senior Frontend Engineer role at Acme Studio. With 5+ years shipping high-performance TypeScript and React web applications with zero-latency client-side architectures, I focus on turning complex browser workflows into fast, dependable products.',
  body:
    'In my recent engineering work, I built client-side document workflows reducing server processing costs by 100%, and improved Core Web Vitals LCP from 3.4s to 0.9s using Astro islands and Web Workers. Across my core stack—TypeScript, React, Astro, Tailwind CSS, and Cloudflare Workers—I pair clean UI architecture with measurable performance and reliability gains.',
  closing:
    'I would welcome the chance to discuss how this experience aligns with Acme Studio’s roadmap for the Senior Frontend Engineer team. Thank you for your time and consideration.',
  signOff: 'Best regards,',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function isTone(value: unknown): value is CoverLetterTone {
  return value === 'Direct' || value === 'Formal' || value === 'Startup';
}

export function normalizeCoverLetterData(raw: unknown): CoverLetterData {
  if (!isRecord(raw)) {
    return { ...DEFAULT_COVER_LETTER, date: formatCoverLetterDate() };
  }
  const tone: CoverLetterTone = isTone(raw.tone) ? raw.tone : 'Direct';
  const achievements = Array.isArray(raw.achievements)
    ? raw.achievements.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [...DEFAULT_COVER_LETTER.achievements];

  return {
    fullName: asString(raw.fullName, DEFAULT_COVER_LETTER.fullName),
    email: asString(raw.email, ''),
    phone: asString(raw.phone, ''),
    location: asString(raw.location, ''),
    portfolioUrl: asString(raw.portfolioUrl, ''),
    targetRole: asString(raw.targetRole, ''),
    companyName: asString(raw.companyName, ''),
    hiringManager: asString(raw.hiringManager, 'Hiring Manager'),
    date: asString(raw.date, formatCoverLetterDate()),
    summary: asString(raw.summary, ''),
    skills: asString(raw.skills, ''),
    achievements,
    tone,
    opening: asString(raw.opening, ''),
    body: asString(raw.body, ''),
    closing: asString(raw.closing, ''),
    signOff: asString(raw.signOff, defaultSignOffForTone(tone)),
  };
}

export function normalizeCoverLetterLayout(raw: unknown): CoverLetterLayoutSettings {
  if (!isRecord(raw)) return { ...DEFAULT_COVER_LETTER_LAYOUT };
  const paperSize: PaperSize = raw.paperSize === 'letter' ? 'letter' : 'a4';
  const font: ResumeFont =
    raw.font === 'serif' || raw.font === 'helvetica' || raw.font === 'mono' ? raw.font : 'sans';
  const density: ResumeDensity =
    raw.density === 'compact' || raw.density === 'airy' ? raw.density : 'balanced';
  return { paperSize, font, density };
}

export function buildContactLine(data: Pick<CoverLetterData, 'location' | 'email' | 'phone' | 'portfolioUrl'>): string {
  return [data.location, data.email, data.phone, data.portfolioUrl]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' | ');
}

export function splitContactLine(contact: string): {
  location: string;
  email: string;
  phone: string;
  portfolioUrl: string;
} {
  const parts = contact
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  let location = '';
  let email = '';
  let phone = '';
  let portfolioUrl = '';

  for (const part of parts) {
    if (!email && /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(part)) {
      email = part;
    } else if (!phone && /^\+?[\d\s().-]{7,}$/.test(part)) {
      phone = part;
    } else if (!portfolioUrl && /(https?:\/\/|linkedin\.com|github\.com|\.dev|\.io|\.com)/i.test(part)) {
      portfolioUrl = part;
    } else if (!location) {
      location = part;
    } else if (!portfolioUrl) {
      portfolioUrl = part;
    }
  }

  return { location, email, phone, portfolioUrl };
}

export function normalizeLayoutRecord(raw: unknown): ResumeLayoutSettings | undefined {
  if (!isRecord(raw)) return undefined;
  return normalizeCoverLetterLayout(raw);
}
