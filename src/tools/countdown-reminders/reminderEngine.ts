import type { IcsEvent } from '../../lib/ics';

export type ReminderCategory = 'exam' | 'interview' | 'bill' | 'renewal' | 'trip' | 'other';

export interface ReminderEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  allDay: boolean;
  category: ReminderCategory;
  notes: string;
  alarmMinutes: number;
  yearlyRecurring: boolean;
  pinned: boolean;
  updatedAt: string;
}

export interface ComputedCountdown {
  event: ReminderEvent;
  targetMs: number;
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  nextOccurrenceDate: string;
}

function parseDateLocal(dateIso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function formatDateLocal(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysInMonthLocal(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function resolveEventTargetMs(event: ReminderEvent, nowMs: number): { targetMs: number; dateIso: string } {
  const parsed = parseDateLocal(event.date);
  if (!parsed) {
    return { targetMs: nowMs, dateIso: event.date };
  }
  const [hh, mm] = event.time ? event.time.split(':').map((n) => Number(n) || 0) : [9, 0];

  const makeTarget = (year: number) => {
    const safeDay = Math.min(parsed.day, daysInMonthLocal(year, parsed.month));
    const dt = event.allDay
      ? new Date(year, parsed.month - 1, safeDay, 0, 0, 0)
      : new Date(year, parsed.month - 1, safeDay, hh, mm, 0);
    return { ms: dt.getTime(), dateIso: formatDateLocal(year, parsed.month, safeDay) };
  };

  let res = makeTarget(parsed.year);
  if (event.yearlyRecurring && res.ms < nowMs) {
    const nowYear = new Date(nowMs).getFullYear();
    res = makeTarget(Math.max(parsed.year + 1, nowYear));
    if (res.ms < nowMs) {
      res = makeTarget(nowYear + 1);
    }
  }
  return { targetMs: res.ms, dateIso: res.dateIso };
}

export function computeCountdown(event: ReminderEvent, nowMs: number): ComputedCountdown {
  const { targetMs, dateIso } = resolveEventTargetMs(event, nowMs);
  const diffMs = targetMs - nowMs;
  const isPast = diffMs < 0;
  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  return {
    event,
    targetMs,
    isPast,
    days: Math.floor(absSec / 86400),
    hours: Math.floor((absSec % 86400) / 3600),
    minutes: Math.floor((absSec % 3600) / 60),
    seconds: absSec % 60,
    nextOccurrenceDate: dateIso,
  };
}

export function buildReminderIcsEvents(
  events: readonly ReminderEvent[],
  yearlyOccurrences = 5
): IcsEvent[] {
  const out: IcsEvent[] = [];
  const safeCount = Math.max(1, Math.min(10, Math.trunc(yearlyOccurrences)));

  for (const event of events) {
    const parsed = parseDateLocal(event.date);
    if (!parsed) continue;
    const copies = event.yearlyRecurring ? safeCount : 1;

    for (let i = 0; i < copies; i += 1) {
      const year = parsed.year + i;
      const safeDay = Math.min(parsed.day, daysInMonthLocal(year, parsed.month));
      const dateStr = formatDateLocal(year, parsed.month, safeDay);

      if (event.allDay) {
        out.push({
          uid: `lk-rem-${event.id}-${year}@localkit.local`,
          summary: event.title,
          description: event.notes || `Category: ${event.category}`,
          start: dateStr,
          allDay: true,
          alarm: event.alarmMinutes > 0 ? event.alarmMinutes : undefined,
        });
      } else {
        const [hh, mm] = event.time ? event.time.split(':').map((n) => Number(n) || 0) : [9, 0];
        const start = new Date(year, parsed.month - 1, safeDay, hh, mm, 0);
        out.push({
          uid: `lk-rem-${event.id}-${year}@localkit.local`,
          summary: event.title,
          description: event.notes || `Category: ${event.category}`,
          start,
          end: new Date(start.getTime() + 3600000),
          allDay: false,
          alarm: event.alarmMinutes > 0 ? event.alarmMinutes : undefined,
        });
      }
    }
  }
  return out;
}

export function createSampleReminders(): ReminderEvent[] {
  const now = new Date();
  const plusDays = (days: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return formatDateLocal(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };
  return [
    {
      id: `rem-exam-${Date.now()}`,
      title: 'Final Algorithms Exam',
      date: plusDays(18),
      time: '09:00',
      allDay: false,
      category: 'exam',
      notes: 'Hall B, bring student ID',
      alarmMinutes: 1440,
      yearlyRecurring: false,
      pinned: true,
      updatedAt: now.toISOString(),
    },
    {
      id: `rem-passport-${Date.now() + 1}`,
      title: 'Annual Domain Renewal',
      date: plusDays(42),
      time: '00:00',
      allDay: true,
      category: 'renewal',
      notes: 'Check auto-renew billing card',
      alarmMinutes: 10080,
      yearlyRecurring: true,
      pinned: false,
      updatedAt: now.toISOString(),
    },
    {
      id: `rem-bill-${Date.now() + 2}`,
      title: 'Quarterly Insurance Payment',
      date: plusDays(7),
      time: '12:00',
      allDay: true,
      category: 'bill',
      notes: 'Confirm bank transfer receipt',
      alarmMinutes: 2880,
      yearlyRecurring: false,
      pinned: false,
      updatedAt: now.toISOString(),
    },
  ];
}
