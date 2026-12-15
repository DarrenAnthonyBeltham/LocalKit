export const JOB_STATUSES = [
  'Wishlist',
  'Applied',
  'Screening',
  'Interview',
  'Offer',
  'Rejected',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const FREE_JOB_LIMIT = 15;

export type TrackerViewMode = 'table' | 'kanban';

export type FollowUpUrgency = 'overdue' | 'due-soon' | 'scheduled' | 'none';

export interface JobApplication {
  id: string;
  company: string;
  roleTitle: string;
  location: string;
  salaryRange: string;
  status: JobStatus;
  appliedDate: string;
  followUpDate: string;
  jobUrl: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpBadgeInfo {
  urgency: FollowUpUrgency;
  label: string;
  diffDays: number | null;
}

export function getTodayIso(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso.trim());
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date();
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDayUtcMs(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  return Number.isFinite(utc) ? utc : null;
}

export function computeFollowUpStatus(
  followUpDate: string,
  status: JobStatus
): FollowUpBadgeInfo {
  if (!followUpDate.trim() || status === 'Rejected') {
    return { urgency: 'none', label: '', diffDays: null };
  }

  const targetMs = parseIsoDayUtcMs(followUpDate);
  const todayMs = parseIsoDayUtcMs(getTodayIso());
  if (targetMs === null || todayMs === null) {
    return { urgency: 'none', label: '', diffDays: null };
  }

  const diffDays = Math.round((targetMs - todayMs) / 86400000);

  if (diffDays < 0) {
    return {
      urgency: 'overdue',
      label: `Overdue · ${Math.abs(diffDays)}d`,
      diffDays,
    };
  }
  if (diffDays === 0) {
    return {
      urgency: 'due-soon',
      label: 'Due Soon · Today',
      diffDays,
    };
  }
  if (diffDays <= 3) {
    return {
      urgency: 'due-soon',
      label: `Due Soon · ${diffDays}d`,
      diffDays,
    };
  }
  return {
    urgency: 'scheduled',
    label: `In ${diffDays}d`,
    diffDays,
  };
}

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === 'string' && (JOB_STATUSES as readonly string[]).includes(value);
}

export function createEmptyJobApplication(defaultStatus: JobStatus = 'Applied'): JobApplication {
  const now = new Date().toISOString();
  const today = getTodayIso();
  return {
    id: `job-${crypto.randomUUID()}`,
    company: '',
    roleTitle: '',
    location: '',
    salaryRange: '',
    status: defaultStatus,
    appliedDate: defaultStatus === 'Wishlist' ? '' : today,
    followUpDate: defaultStatus === 'Rejected' ? '' : addDaysIso(today, 5),
    jobUrl: '',
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeJobApplication(raw: unknown, fallbackId?: string): JobApplication {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Partial<JobApplication>;
  const now = new Date().toISOString();
  return {
    id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : fallbackId || `job-${crypto.randomUUID()}`,
    company: typeof rec.company === 'string' ? rec.company : '',
    roleTitle: typeof rec.roleTitle === 'string' ? rec.roleTitle : '',
    location: typeof rec.location === 'string' ? rec.location : '',
    salaryRange: typeof rec.salaryRange === 'string' ? rec.salaryRange : '',
    status: isJobStatus(rec.status) ? rec.status : 'Wishlist',
    appliedDate: typeof rec.appliedDate === 'string' ? rec.appliedDate : '',
    followUpDate: typeof rec.followUpDate === 'string' ? rec.followUpDate : '',
    jobUrl: typeof rec.jobUrl === 'string' ? rec.jobUrl : '',
    notes: typeof rec.notes === 'string' ? rec.notes : '',
    createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : now,
    updatedAt: typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : now,
  };
}

export function createSamplePipeline(): JobApplication[] {
  const today = getTodayIso();
  const now = new Date().toISOString();

  return [
    {
      id: 'sample-job-linear',
      company: 'Linear',
      roleTitle: 'Senior Product Engineer',
      location: 'Remote (US / EU)',
      salaryRange: '$185k – $220k',
      status: 'Interview',
      appliedDate: addDaysIso(today, -14),
      followUpDate: addDaysIso(today, 1),
      jobUrl: 'https://linear.app/careers',
      notes: 'System design round with engineering lead; prep sync engine & local-first architecture notes.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-stripe',
      company: 'Stripe',
      roleTitle: 'Staff Frontend Architect',
      location: 'San Francisco, CA (Hybrid)',
      salaryRange: '$210k – $255k',
      status: 'Screening',
      appliedDate: addDaysIso(today, -9),
      followUpDate: addDaysIso(today, -2),
      jobUrl: 'https://stripe.com/jobs',
      notes: 'Recruiter screen completed; follow up on technical deep-dive scheduling.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-raycast',
      company: 'Raycast',
      roleTitle: 'TypeScript Platform Engineer',
      location: 'Remote (Europe)',
      salaryRange: '€125k – €150k',
      status: 'Offer',
      appliedDate: addDaysIso(today, -26),
      followUpDate: addDaysIso(today, 2),
      jobUrl: 'https://www.raycast.com/jobs',
      notes: 'Written offer received; review equity vesting schedule and respond by deadline.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-cloudflare',
      company: 'Cloudflare',
      roleTitle: 'Systems UI Engineer, Workers',
      location: 'Austin, TX (Hybrid)',
      salaryRange: '$170k – $200k',
      status: 'Applied',
      appliedDate: addDaysIso(today, -6),
      followUpDate: today,
      jobUrl: 'https://www.cloudflare.com/careers/',
      notes: 'Submitted tailored resume highlighting edge compute and WebAssembly tooling.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-vercel',
      company: 'Vercel',
      roleTitle: 'DX Engineer, Frameworks',
      location: 'Remote',
      salaryRange: '$175k – $205k',
      status: 'Applied',
      appliedDate: addDaysIso(today, -3),
      followUpDate: addDaysIso(today, 5),
      jobUrl: 'https://vercel.com/careers',
      notes: 'Referred by former teammate; check in with hiring manager next week.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-figma',
      company: 'Figma',
      roleTitle: 'Software Engineer, Design Systems',
      location: 'New York, NY (Hybrid)',
      salaryRange: '$180k – $215k',
      status: 'Wishlist',
      appliedDate: '',
      followUpDate: addDaysIso(today, 4),
      jobUrl: 'https://www.figma.com/careers/',
      notes: 'Finalize portfolio case study on Canvas rendering and keyboard accessibility before applying.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-supabase',
      company: 'Supabase',
      roleTitle: 'Dashboard Performance Engineer',
      location: 'Remote (Global)',
      salaryRange: '$160k – $190k',
      status: 'Screening',
      appliedDate: addDaysIso(today, -11),
      followUpDate: addDaysIso(today, 3),
      jobUrl: 'https://supabase.com/careers',
      notes: 'Async take-home query inspector exercise due in 3 days.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-job-notion',
      company: 'Notion',
      roleTitle: 'Product Infrastructure Engineer',
      location: 'San Francisco, CA',
      salaryRange: '$185k – $220k',
      status: 'Rejected',
      appliedDate: addDaysIso(today, -32),
      followUpDate: '',
      jobUrl: 'https://www.notion.so/careers',
      notes: 'Team filled headcount internally; recruiter offered to reconnect in Q3.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
