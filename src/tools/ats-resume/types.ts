export type ResumeSectionKey = 'summary' | 'experience' | 'projects' | 'education' | 'skills';

export type PaperSize = 'a4' | 'letter';

export type ResumeFont = 'sans' | 'serif' | 'helvetica' | 'mono';

export type ResumeDensity = 'compact' | 'balanced' | 'airy';

export interface ResumeLayoutSettings {
  paperSize: PaperSize;
  font: ResumeFont;
  density: ResumeDensity;
}

export interface ExperienceEntry {
  id: string;
  role: string;
  company: string;
  location: string;
  dateRange: string;
  bullets: string[];
}

export interface ProjectEntry {
  id: string;
  name: string;
  role: string;
  dateRange: string;
  link: string;
  bullets: string[];
}

export interface EducationEntry {
  id: string;
  degree: string;
  institution: string;
  location: string;
  dateRange: string;
  details: string;
}

export interface ResumeData {
  fullName: string;
  contact: string;
  summary: string;
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  skills: string;
  sectionOrder: ResumeSectionKey[];
  visibleSections: Record<ResumeSectionKey, boolean>;
}

export const ALL_SECTIONS: readonly ResumeSectionKey[] = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
];

export const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Summary',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
};

export const DEFAULT_VISIBLE_SECTIONS: Record<ResumeSectionKey, boolean> = {
  summary: true,
  experience: true,
  projects: true,
  education: true,
  skills: true,
};

export const DEFAULT_LAYOUT_SETTINGS: ResumeLayoutSettings = {
  paperSize: 'a4',
  font: 'sans',
  density: 'balanced',
};

export function generateEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyExperience(): ExperienceEntry {
  return {
    id: generateEntryId(),
    role: '',
    company: '',
    location: '',
    dateRange: '',
    bullets: [''],
  };
}

export function createEmptyProject(): ProjectEntry {
  return {
    id: generateEntryId(),
    name: '',
    role: '',
    dateRange: '',
    link: '',
    bullets: [''],
  };
}

export function createEmptyEducation(): EducationEntry {
  return {
    id: generateEntryId(),
    degree: '',
    institution: '',
    location: '',
    dateRange: '',
    details: '',
  };
}

export const DEFAULT_RESUME: ResumeData = {
  fullName: 'Alex Morgan',
  contact: 'Jakarta, ID | alex@example.com | linkedin.com/in/alexmorgan',
  summary:
    'Frontend Engineer with 5+ years shipping high-performance TypeScript and React web applications with zero-latency client-side architectures.',
  experience: [
    {
      id: 'exp-default-1',
      role: 'Senior Frontend Engineer',
      company: 'Acme Corp',
      location: 'Jakarta, ID',
      dateRange: '2023–Present',
      bullets: [
        'Built client-side document workflows reducing server processing costs by 100%.',
        'Improved Core Web Vitals LCP from 3.4s to 0.9s using Astro islands and Web Workers.',
        'Architected design system primitives in React, TypeScript, and Tailwind CSS adopted across 14 product surfaces.',
      ],
    },
    {
      id: 'exp-default-2',
      role: 'Software Engineer',
      company: 'Orbit Labs',
      location: 'Remote',
      dateRange: '2020–2023',
      bullets: [
        'Delivered offline-first SaaS dashboards backed by IndexedDB and Cloudflare Workers.',
        'Increased automated test coverage from 42% to 91% and cut CI build duration by 38%.',
      ],
    },
  ],
  projects: [
    {
      id: 'proj-default-1',
      name: 'LocalKit Workbench',
      role: 'Creator · TypeScript, React, WebAssembly',
      dateRange: '2024–Present',
      link: 'github.com/alexmorgan/localkit',
      bullets: [
        'Engineered 5 zero-server browser utilities processing 100% of files locally via Web Workers and IndexedDB.',
        'Reduced client bundle payload by 44% through lazy dynamic imports for PDF and DOCX engines.',
      ],
    },
  ],
  education: [
    {
      id: 'edu-default-1',
      degree: 'B.S. in Computer Science',
      institution: 'Universitas Indonesia',
      location: 'Depok, ID',
      dateRange: '2016–2020',
      details: 'Cum Laude, Focus in Distributed Systems and Human-Computer Interaction',
    },
  ],
  skills: 'TypeScript, React, Astro, Tailwind CSS, WebAssembly, Cloudflare Workers, IndexedDB, SQL',
  sectionOrder: [...ALL_SECTIONS],
  visibleSections: { ...DEFAULT_VISIBLE_SECTIONS },
};

function splitHeaderMeta(headerLine: string): { primary: string; secondary: string; dateRange: string } {
  let working = headerLine.trim();
  let dateRange = '';
  const dateMatch = working.match(/\(([^()]+)\)\s*$/);
  if (dateMatch && dateMatch[1]) {
    dateRange = dateMatch[1].trim();
    working = working.slice(0, dateMatch.index).trim();
  }
  const dashSplit = working.split(/\s+[—–-]\s+/);
  if (dashSplit.length >= 2) {
    return {
      primary: dashSplit[0]?.trim() ?? '',
      secondary: dashSplit.slice(1).join(' — ').trim(),
      dateRange,
    };
  }
  return {
    primary: working,
    secondary: '',
    dateRange,
  };
}

function parseLegacyExperience(raw: string): ExperienceEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const blocks = trimmed.split(/\r?\n\s*\r?\n/).filter((b) => b.trim().length > 0);
  const entries: ExperienceEntry[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;

    const firstLine = lines[0] ?? '';
    const isBulletOnly = /^[-•*]\s+/.test(firstLine);
    if (isBulletOnly) {
      entries.push({
        id: generateEntryId(),
        role: 'Experience',
        company: '',
        location: '',
        dateRange: '',
        bullets: lines.map((l) => l.replace(/^[-•*]\s+/, '').trim()).filter(Boolean),
      });
      continue;
    }

    const { primary, secondary, dateRange } = splitHeaderMeta(firstLine);
    const bullets = lines
      .slice(1)
      .map((l) => l.replace(/^[-•*]\s+/, '').trim())
      .filter(Boolean);

    entries.push({
      id: generateEntryId(),
      role: primary,
      company: secondary,
      location: '',
      dateRange,
      bullets: bullets.length > 0 ? bullets : [''],
    });
  }

  return entries;
}

function parseLegacyEducation(raw: string): EducationEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((line) => {
    const { primary, secondary, dateRange } = splitHeaderMeta(line);
    return {
      id: generateEntryId(),
      degree: primary,
      institution: secondary,
      location: '',
      dateRange,
      details: '',
    };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isSectionKey(value: unknown): value is ResumeSectionKey {
  return typeof value === 'string' && (ALL_SECTIONS as readonly string[]).includes(value);
}

function normalizeBullets(value: unknown): string[] {
  let bullets: string[] = [];
  if (Array.isArray(value)) {
    bullets = value.filter((b): b is string => typeof b === 'string');
  } else if (typeof value === 'string') {
    bullets = value
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-•*]\s+/, '').trim())
      .filter(Boolean);
  }
  return bullets.length > 0 ? bullets : [''];
}

function normalizeExperienceEntry(item: unknown): ExperienceEntry | null {
  if (!isRecord(item)) return null;
  const bulletsSource = item.bullets ?? item.highlights;
  const dateRange =
    asString(item.dateRange) ||
    [asString(item.startDate), asString(item.endDate)].filter(Boolean).join('–');
  return {
    id: asString(item.id) || generateEntryId(),
    role: asString(item.role) || asString(item.position),
    company: asString(item.company) || asString(item.name),
    location: asString(item.location),
    dateRange,
    bullets: normalizeBullets(bulletsSource),
  };
}

function normalizeProjectEntry(item: unknown): ProjectEntry | null {
  if (!isRecord(item)) return null;
  const bulletsSource = item.bullets ?? item.highlights ?? item.description;
  const roleFromKeywords = Array.isArray(item.keywords)
    ? item.keywords.filter((k): k is string => typeof k === 'string').join(', ')
    : '';
  const dateRange =
    asString(item.dateRange) ||
    asString(item.date) ||
    [asString(item.startDate), asString(item.endDate)].filter(Boolean).join('–');
  return {
    id: asString(item.id) || generateEntryId(),
    name: asString(item.name) || asString(item.title),
    role: asString(item.role) || asString(item.stack) || roleFromKeywords,
    dateRange,
    link: asString(item.link) || asString(item.url),
    bullets: normalizeBullets(bulletsSource),
  };
}

function normalizeEducationEntry(item: unknown): EducationEntry | null {
  if (!isRecord(item)) return null;
  const degree =
    asString(item.degree) ||
    [asString(item.studyType), asString(item.area)].filter(Boolean).join(' in ');
  const dateRange =
    asString(item.dateRange) ||
    [asString(item.startDate), asString(item.endDate)].filter(Boolean).join('–');
  return {
    id: asString(item.id) || generateEntryId(),
    degree,
    institution: asString(item.institution),
    location: asString(item.location),
    dateRange,
    details: asString(item.details) || asString(item.score),
  };
}

function normalizeSectionOrder(value: unknown): ResumeSectionKey[] {
  const ordered: ResumeSectionKey[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (isSectionKey(item) && !ordered.includes(item)) {
        ordered.push(item);
      }
    }
  }
  for (const key of ALL_SECTIONS) {
    if (!ordered.includes(key)) {
      ordered.push(key);
    }
  }
  return ordered;
}

function normalizeVisibleSections(value: unknown): Record<ResumeSectionKey, boolean> {
  const result: Record<ResumeSectionKey, boolean> = { ...DEFAULT_VISIBLE_SECTIONS };
  if (isRecord(value)) {
    for (const key of ALL_SECTIONS) {
      if (typeof value[key] === 'boolean') {
        result[key] = value[key];
      }
    }
  }
  return result;
}

function extractContactFromBasics(basics: Record<string, unknown>): string {
  const parts: string[] = [];
  if (isRecord(basics.location)) {
    const loc = [asString(basics.location.city), asString(basics.location.region)]
      .filter(Boolean)
      .join(', ');
    if (loc) parts.push(loc);
  }
  const email = asString(basics.email);
  const phone = asString(basics.phone);
  const url = asString(basics.url);
  if (email) parts.push(email);
  if (phone) parts.push(phone);
  if (url) parts.push(url);
  return parts.join(' | ');
}

function normalizeSkillsValue(rawSkills: unknown): string {
  if (typeof rawSkills === 'string') return rawSkills;
  if (Array.isArray(rawSkills)) {
    const items: string[] = [];
    for (const entry of rawSkills) {
      if (typeof entry === 'string' && entry.trim()) {
        items.push(entry.trim());
      } else if (isRecord(entry)) {
        if (Array.isArray(entry.keywords)) {
          for (const kw of entry.keywords) {
            if (typeof kw === 'string' && kw.trim()) {
              items.push(kw.trim());
            }
          }
        } else if (typeof entry.name === 'string' && entry.name.trim()) {
          items.push(entry.name.trim());
        }
      }
    }
    return items.join(', ');
  }
  return '';
}

export function normalizeResumeData(raw: unknown): ResumeData {
  if (!isRecord(raw)) {
    return {
      ...DEFAULT_RESUME,
      sectionOrder: [...ALL_SECTIONS],
      visibleSections: { ...DEFAULT_VISIBLE_SECTIONS },
    };
  }

  const basics = isRecord(raw.basics) ? raw.basics : null;

  let experience: ExperienceEntry[] = [];
  if (typeof raw.experience === 'string') {
    experience = parseLegacyExperience(raw.experience);
  } else if (Array.isArray(raw.experience)) {
    experience = raw.experience
      .map(normalizeExperienceEntry)
      .filter((entry): entry is ExperienceEntry => entry !== null);
  } else if (Array.isArray(raw.work)) {
    experience = raw.work
      .map(normalizeExperienceEntry)
      .filter((entry): entry is ExperienceEntry => entry !== null);
  }

  let projects: ProjectEntry[] = [];
  if (Array.isArray(raw.projects)) {
    projects = raw.projects
      .map(normalizeProjectEntry)
      .filter((entry): entry is ProjectEntry => entry !== null);
  }

  let education: EducationEntry[] = [];
  if (typeof raw.education === 'string') {
    education = parseLegacyEducation(raw.education);
  } else if (Array.isArray(raw.education)) {
    education = raw.education
      .map(normalizeEducationEntry)
      .filter((entry): entry is EducationEntry => entry !== null);
  }

  return {
    fullName: asString(raw.fullName) || (basics ? asString(basics.name) : ''),
    contact: asString(raw.contact) || (basics ? extractContactFromBasics(basics) : ''),
    summary: asString(raw.summary) || (basics ? asString(basics.summary) : ''),
    experience,
    projects,
    education,
    skills: normalizeSkillsValue(raw.skills),
    sectionOrder: normalizeSectionOrder(raw.sectionOrder),
    visibleSections: normalizeVisibleSections(raw.visibleSections),
  };
}

function normalizeLayoutSettings(raw: unknown): Partial<ResumeLayoutSettings> | undefined {
  if (!isRecord(raw)) return undefined;
  const next: Partial<ResumeLayoutSettings> = {};
  if (raw.paperSize === 'a4' || raw.paperSize === 'letter') {
    next.paperSize = raw.paperSize;
  }
  if (
    raw.font === 'sans' ||
    raw.font === 'serif' ||
    raw.font === 'helvetica' ||
    raw.font === 'mono'
  ) {
    next.font = raw.font;
  }
  if (raw.density === 'compact' || raw.density === 'balanced' || raw.density === 'airy') {
    next.density = raw.density;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

const RECOGNIZED_RESUME_KEYS = [
  'fullName',
  'contact',
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'basics',
  'work',
];

export function parseImportedResumeJson(jsonText: string): {
  resume: ResumeData;
  layout?: Partial<ResumeLayoutSettings>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Please select a valid .json resume file.');
  }

  if (!isRecord(parsed)) {
    throw new Error('JSON file must contain a resume object at the top level.');
  }

  const candidate = isRecord(parsed.resume) ? parsed.resume : parsed;
  const hasRecognizedField = RECOGNIZED_RESUME_KEYS.some((key) => key in candidate);
  if (!hasRecognizedField) {
    throw new Error(
      'Unrecognized resume JSON schema. Expected fields such as fullName, experience, projects, education, skills, or JSON Resume basics.'
    );
  }

  const resume = normalizeResumeData(candidate);
  const layout = normalizeLayoutSettings(parsed.layout);
  return { resume, layout };
}

export function serializeResumeJson(resume: ResumeData, layout: ResumeLayoutSettings): string {
  return JSON.stringify(
    {
      schema: 'localkit-ats-resume-v2',
      exportedAt: new Date().toISOString(),
      ...resume,
      layout,
    },
    null,
    2
  );
}

export function flattenResumeText(resume: ResumeData): string {
  const parts: string[] = [resume.fullName, resume.contact];
  for (const section of resume.sectionOrder) {
    if (!resume.visibleSections[section]) continue;
    if (section === 'summary') {
      parts.push(resume.summary);
    } else if (section === 'experience') {
      parts.push(
        resume.experience
          .map((e) => [e.role, e.company, e.location, e.dateRange, ...e.bullets].join(' '))
          .join(' ')
      );
    } else if (section === 'projects') {
      parts.push(
        resume.projects
          .map((p) => [p.name, p.role, p.dateRange, p.link, ...p.bullets].join(' '))
          .join(' ')
      );
    } else if (section === 'education') {
      parts.push(
        resume.education
          .map((e) => [e.degree, e.institution, e.location, e.dateRange, e.details].join(' '))
          .join(' ')
      );
    } else if (section === 'skills') {
      parts.push(resume.skills);
    }
  }
  return parts.join(' ');
}
