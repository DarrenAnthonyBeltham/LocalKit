import type { IcsEvent } from '../../lib/ics';

export type TimetableMode = 'class' | 'shift';
export type RotationWeek = 'ALL' | 'A' | 'B';
export type ShiftTag = 'day' | 'evening' | 'night' | 'off' | 'custom';

export interface ScheduleBlock {
  id: string;
  day: number;
  startTime: string;
  endTime: string;
  title: string;
  location: string;
  person: string;
  notes: string;
  color: string;
  rotation: RotationWeek;
  shiftTag?: ShiftTag;
}

export interface TimetableDoc {
  id: string;
  name: string;
  mode: TimetableMode;
  useRotation: boolean;
  blocks: ScheduleBlock[];
  updatedAt: string;
}

export interface BlockConflict {
  blockAId: string;
  blockBId: string;
  day: number;
  rotation: 'A' | 'B';
  message: string;
}

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const BLOCK_COLORS = [
  '#18181b',
  '#2563eb',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#db2777',
] as const;

export function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function getBlockDurationMinutes(block: ScheduleBlock): number {
  if (block.shiftTag === 'off') return 0;
  const start = parseTimeToMinutes(block.startTime);
  const end = parseTimeToMinutes(block.endTime);
  if (start === null || end === null) return 0;
  if (end === start) return 0;
  return end > start ? end - start : 1440 - start + end;
}

interface DaySegment {
  block: ScheduleBlock;
  day: number;
  start: number;
  end: number;
}

function expandBlockSegments(block: ScheduleBlock): DaySegment[] {
  if (block.shiftTag === 'off') return [];
  const start = parseTimeToMinutes(block.startTime);
  const end = parseTimeToMinutes(block.endTime);
  if (start === null || end === null || start === end) return [];
  if (end > start) {
    return [{ block, day: block.day, start, end }];
  }
  const nextDay = (block.day + 1) % 7;
  return [
    { block, day: block.day, start, end: 1440 },
    { block, day: nextDay, start: 0, end },
  ];
}

function rotationAppliesToWeek(rotation: RotationWeek, week: 'A' | 'B'): boolean {
  return rotation === 'ALL' || rotation === week;
}

export function detectBlockConflicts(
  blocks: readonly ScheduleBlock[],
  useRotation: boolean
): BlockConflict[] {
  const weeks: readonly ('A' | 'B')[] = useRotation ? ['A', 'B'] : ['A'];
  const conflicts: BlockConflict[] = [];
  const seenKeys = new Set<string>();

  for (const week of weeks) {
    const segs: DaySegment[] = [];
    for (const block of blocks) {
      if (rotationAppliesToWeek(block.rotation, week)) {
        segs.push(...expandBlockSegments(block));
      }
    }
    for (let i = 0; i < segs.length; i += 1) {
      for (let j = i + 1; j < segs.length; j += 1) {
        const a = segs[i];
        const b = segs[j];
        if (a.block.id === b.block.id) continue;
        if (a.day !== b.day) continue;
        if (a.start < b.end && b.start < a.end) {
          const ids = [a.block.id, b.block.id].sort();
          const key = `${week}:${a.day}:${ids[0]}:${ids[1]}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          conflicts.push({
            blockAId: ids[0],
            blockBId: ids[1],
            day: a.day,
            rotation: week,
            message: `${DAY_LABELS[a.day]}${useRotation ? ` (Wk ${week})` : ''}: "${a.block.title}" overlaps "${b.block.title}"`,
          });
        }
      }
    }
  }
  return conflicts;
}

export function computeHoursByDay(
  blocks: readonly ScheduleBlock[],
  activeWeek: 'A' | 'B'
): { perDay: number[]; weeklyTotal: number } {
  const perDay = [0, 0, 0, 0, 0, 0, 0];
  let weeklyTotal = 0;
  for (const block of blocks) {
    if (!rotationAppliesToWeek(block.rotation, activeWeek)) continue;
    const hours = getBlockDurationMinutes(block) / 60;
    perDay[block.day] = Number((perDay[block.day] + hours).toFixed(2));
    weeklyTotal += hours;
  }
  return { perDay, weeklyTotal: Number(weeklyTotal.toFixed(2)) };
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}h`;
}

function getMondayOfDate(isoDate: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
  const jsDay = d.getDay();
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + offsetToMonday);
  return d;
}

export function buildTimetableIcsEvents(
  doc: TimetableDoc,
  startDateIso: string,
  weeksCount: number
): IcsEvent[] {
  const monday = getMondayOfDate(startDateIso);
  if (!monday) return [];
  const safeWeeks = Math.max(1, Math.min(24, Math.trunc(weeksCount)));
  const events: IcsEvent[] = [];

  for (let w = 0; w < safeWeeks; w += 1) {
    const weekLabel: 'A' | 'B' = doc.useRotation && w % 2 === 1 ? 'B' : 'A';
    for (const block of doc.blocks) {
      if (block.shiftTag === 'off') continue;
      if (!rotationAppliesToWeek(block.rotation, weekLabel)) continue;
      const startMin = parseTimeToMinutes(block.startTime);
      const durationMin = getBlockDurationMinutes(block);
      if (startMin === null || durationMin <= 0) continue;

      const eventDate = new Date(monday.getTime());
      eventDate.setDate(monday.getDate() + w * 7 + block.day);
      eventDate.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      const endDate = new Date(eventDate.getTime() + durationMin * 60000);

      const descParts = [
        doc.useRotation ? `Rotation Week ${weekLabel}` : '',
        block.person ? `${doc.mode === 'class' ? 'Instructor' : 'Lead'}: ${block.person}` : '',
        block.notes || '',
      ].filter(Boolean);

      events.push({
        uid: `lk-tt-${doc.id}-${block.id}-w${w}@localkit.local`,
        summary: block.title,
        location: block.location || undefined,
        description: descParts.length > 0 ? descParts.join('\n') : undefined,
        start: eventDate,
        end: endDate,
        allDay: false,
      });
    }
  }
  return events;
}

export function createSampleClassTimetable(): TimetableDoc {
  return {
    id: `tt-sample-class-${Date.now()}`,
    name: 'Sample CS Semester',
    mode: 'class',
    useRotation: true,
    updatedAt: new Date().toISOString(),
    blocks: [
      { id: 'c1', day: 0, startTime: '09:00', endTime: '10:30', title: 'Data Structures', location: 'Hall B-204', person: 'Dr. Rivera', notes: 'Bring laptop', color: '#2563eb', rotation: 'ALL' },
      { id: 'c2', day: 1, startTime: '13:00', endTime: '15:00', title: 'Algorithms Lab', location: 'Lab 3', person: 'TA Kim', notes: 'Week A lab session', color: '#059669', rotation: 'A' },
      { id: 'c3', day: 2, startTime: '09:00', endTime: '10:30', title: 'Data Structures', location: 'Hall B-204', person: 'Dr. Rivera', notes: '', color: '#2563eb', rotation: 'ALL' },
      { id: 'c4', day: 3, startTime: '11:00', endTime: '12:30', title: 'Database Systems', location: 'Room 108', person: 'Prof. Patel', notes: 'SQL seminar', color: '#7c3aed', rotation: 'ALL' },
      { id: 'c5', day: 4, startTime: '14:00', endTime: '15:30', title: 'UI Design Studio', location: 'Studio C', person: 'Ms. Novak', notes: 'Week B critique', color: '#d97706', rotation: 'B' },
    ],
  };
}

export function createSampleShiftRoster(): TimetableDoc {
  return {
    id: `tt-sample-shift-${Date.now()}`,
    name: 'Sample 2-Week Shift Roster',
    mode: 'shift',
    useRotation: true,
    updatedAt: new Date().toISOString(),
    blocks: [
      { id: 's1', day: 0, startTime: '08:00', endTime: '16:00', title: 'Day Shift', location: 'Main Desk', person: 'Team Alpha', notes: '', color: '#059669', rotation: 'A', shiftTag: 'day' },
      { id: 's2', day: 1, startTime: '08:00', endTime: '16:00', title: 'Day Shift', location: 'Main Desk', person: 'Team Alpha', notes: '', color: '#059669', rotation: 'A', shiftTag: 'day' },
      { id: 's3', day: 2, startTime: '14:00', endTime: '22:00', title: 'Evening Shift', location: 'Support Floor', person: 'Team Beta', notes: '', color: '#d97706', rotation: 'A', shiftTag: 'evening' },
      { id: 's4', day: 4, startTime: '22:00', endTime: '06:00', title: 'Night Shift', location: 'Ops Center', person: 'Team Gamma', notes: 'Overnight handover at 05:45', color: '#2563eb', rotation: 'B', shiftTag: 'night' },
      { id: 's5', day: 6, startTime: '00:00', endTime: '00:00', title: 'Day Off', location: '', person: '', notes: 'Rest day', color: '#71717a', rotation: 'ALL', shiftTag: 'off' },
    ],
  };
}
