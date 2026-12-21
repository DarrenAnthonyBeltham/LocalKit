import { GLOBAL_CURRENCY_SYMBOLS } from '../../lib/currencies';

export interface TimeEntry {
  id: string;
  date: string;
  client: string;
  project: string;
  description: string;
  durationSeconds: number;
  hourlyRate: number;
  billable: boolean;
  createdAt: string;
}

export interface TimesheetState {
  entries: TimeEntry[];
  currency: string;
  defaultRate: number;
  defaultClient: string;
  defaultProject: string;
  invoiceNotes: string;
}

export interface TimerSession {
  isRunning: boolean;
  startedAtMs: number | null;
  accumulatedSeconds: number;
  client: string;
  project: string;
  description: string;
  hourlyRate: number;
  billable: boolean;
}

export interface WeekDaySlot {
  iso: string;
  shortLabel: string;
  dayNum: string;
  isToday: boolean;
}

export interface WeekBounds {
  startIso: string;
  endIso: string;
  days: WeekDaySlot[];
}

export const CURRENCIES: Record<string, string> = GLOBAL_CURRENCY_SYMBOLS;

export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoLocal(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatIsoLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const d = parseIsoLocal(iso);
  d.setDate(d.getDate() + deltaDays);
  return formatIsoLocal(d);
}

export function getWeekBounds(anchorIso: string): WeekBounds {
  const anchor = parseIsoLocal(anchorIso);
  const dayOfWeek = anchor.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMonday);
  const todayIso = getTodayIso();
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const days: WeekDaySlot[] = [];

  for (let i = 0; i < 7; i += 1) {
    const current = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const iso = formatIsoLocal(current);
    days.push({
      iso,
      shortLabel: labels[i],
      dayNum: String(current.getDate()).padStart(2, '0'),
      isToday: iso === todayIso,
    });
  }

  return {
    startIso: days[0].iso,
    endIso: days[6].iso,
    days,
  };
}

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatHoursDecimal(totalSeconds: number): string {
  const hours = Math.max(0, totalSeconds) / 3600;
  return `${hours.toFixed(2)} h`;
}

export function secondsToBillableQty(totalSeconds: number): number {
  if (totalSeconds <= 0) return 0;
  return Math.max(0.01, Math.round((totalSeconds / 3600) * 100) / 100);
}

export function formatCurrency(amount: number, currency: string): string {
  const symbol = CURRENCIES[currency] || '$';
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'IDR' ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

export function createInitialTimesheetState(): TimesheetState {
  return {
    entries: [],
    currency: 'USD',
    defaultRate: 125,
    defaultClient: 'Nordic Systems AG',
    defaultProject: 'Design System',
    invoiceNotes: 'Time & materials billing generated from LocalKit Timesheet.',
  };
}

export function createInitialTimerSession(state: TimesheetState): TimerSession {
  return {
    isRunning: false,
    startedAtMs: null,
    accumulatedSeconds: 0,
    client: state.defaultClient,
    project: state.defaultProject,
    description: '',
    hourlyRate: state.defaultRate,
    billable: true,
  };
}

export function createSampleTimesheetState(): TimesheetState {
  const bounds = getWeekBounds(getTodayIso());
  const d0 = bounds.days[0].iso;
  const d1 = bounds.days[1].iso;
  const d2 = bounds.days[2].iso;
  const d3 = bounds.days[3].iso;
  const d4 = bounds.days[4].iso;
  const nowIso = new Date().toISOString();

  return {
    currency: 'USD',
    defaultRate: 150,
    defaultClient: 'Nordic Systems AG',
    defaultProject: 'Web Platform',
    invoiceNotes: `Weekly engineering & design retainer (${bounds.startIso} to ${bounds.endIso}). Payment due within 14 days.`,
    entries: [
      {
        id: 'sample-ts-1',
        date: d0,
        client: 'Nordic Systems AG',
        project: 'Web Platform',
        description: 'Architecture specification & token audit',
        durationSeconds: 3 * 3600 + 30 * 60,
        hourlyRate: 150,
        billable: true,
        createdAt: nowIso,
      },
      {
        id: 'sample-ts-2',
        date: d1,
        client: 'Nordic Systems AG',
        project: 'Web Platform',
        description: 'Interactive prototype & state sync implementation',
        durationSeconds: 5 * 3600 + 15 * 60,
        hourlyRate: 150,
        billable: true,
        createdAt: nowIso,
      },
      {
        id: 'sample-ts-3',
        date: d2,
        client: 'Nordic Systems AG',
        project: 'QA & Accessibility',
        description: 'Keyboard navigation & contrast compliance pass',
        durationSeconds: 4 * 3600,
        hourlyRate: 135,
        billable: true,
        createdAt: nowIso,
      },
      {
        id: 'sample-ts-4',
        date: d2,
        client: 'Internal',
        project: 'Ops & Admin',
        description: 'Weekly sprint triage and tooling maintenance',
        durationSeconds: 1 * 3600 + 30 * 60,
        hourlyRate: 0,
        billable: false,
        createdAt: nowIso,
      },
      {
        id: 'sample-ts-5',
        date: d3,
        client: 'Helvetia Studio',
        project: 'Brand Microsite',
        description: 'Responsive grid layout & print stylesheet',
        durationSeconds: 4 * 3600 + 45 * 60,
        hourlyRate: 165,
        billable: true,
        createdAt: nowIso,
      },
      {
        id: 'sample-ts-6',
        date: d4,
        client: 'Nordic Systems AG',
        project: 'Web Platform',
        description: 'Production bundle verification & client handoff',
        durationSeconds: 3 * 3600,
        hourlyRate: 150,
        billable: true,
        createdAt: nowIso,
      },
    ],
  };
}

export function normalizeTimesheetState(raw: unknown): TimesheetState {
  const base = createInitialTimesheetState();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<TimesheetState>;

  const entries: TimeEntry[] = Array.isArray(src.entries)
    ? src.entries
        .filter((item): item is TimeEntry => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `ts-${idx + 1}`,
          date: typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : getTodayIso(),
          client: typeof item.client === 'string' ? item.client : '',
          project: typeof item.project === 'string' ? item.project : '',
          description: typeof item.description === 'string' ? item.description : '',
          durationSeconds: Number.isFinite(Number(item.durationSeconds))
            ? Math.max(0, Math.round(Number(item.durationSeconds)))
            : 0,
          hourlyRate: Number.isFinite(Number(item.hourlyRate)) ? Math.max(0, Number(item.hourlyRate)) : 0,
          billable: Boolean(item.billable),
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        }))
    : [];

  return {
    entries,
    currency: typeof src.currency === 'string' && src.currency in CURRENCIES ? src.currency : base.currency,
    defaultRate:
      Number.isFinite(Number(src.defaultRate)) && Number(src.defaultRate) >= 0
        ? Number(src.defaultRate)
        : base.defaultRate,
    defaultClient: typeof src.defaultClient === 'string' ? src.defaultClient : base.defaultClient,
    defaultProject: typeof src.defaultProject === 'string' ? src.defaultProject : base.defaultProject,
    invoiceNotes: typeof src.invoiceNotes === 'string' ? src.invoiceNotes : base.invoiceNotes,
  };
}
