import type { IcsEvent } from '../../lib/ics';

export type HabitScheduleType = 'daily' | 'weekdays' | 'weekly';

export interface HabitCheckin {
  count: number;
  frozen?: boolean;
  note?: string;
}

export interface HabitItem {
  id: string;
  name: string;
  color: string;
  schedule: HabitScheduleType;
  weekdays: number[];
  timesPerWeek: number;
  targetPerDay: number;
  archived: boolean;
  createdAt: string;
  history: Record<string, HabitCheckin>;
}

export interface HabitStreakStats {
  currentStreak: number;
  longestStreak: number;
  completedLast30Days: number;
  todayCount: number;
  todayDone: boolean;
  todayFrozen: boolean;
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDateKeyLocal(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0);
}

export function addDaysLocal(dateKey: string, deltaDays: number): string {
  const d = parseDateKeyLocal(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

function getMondayKey(dateKey: string): string {
  const d = parseDateKeyLocal(dateKey);
  const jsDay = d.getDay();
  const diff = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diff);
  return toLocalDateKey(d);
}

export function isHabitScheduledOn(habit: HabitItem, dateKey: string): boolean {
  if (habit.schedule === 'daily') return true;
  if (habit.schedule === 'weekdays') {
    const wd = parseDateKeyLocal(dateKey).getDay();
    return habit.weekdays.includes(wd);
  }
  return true;
}

function isCompletedOn(habit: HabitItem, dateKey: string): boolean {
  const entry = habit.history[dateKey];
  return Boolean(entry && entry.count >= Math.max(1, habit.targetPerDay));
}

function isFrozenOn(habit: HabitItem, dateKey: string): boolean {
  return Boolean(habit.history[dateKey]?.frozen);
}

export function computeHabitStreaks(habit: HabitItem, todayKey: string): HabitStreakStats {
  const todayEntry = habit.history[todayKey];
  const todayCount = todayEntry?.count ?? 0;
  const todayDone = isCompletedOn(habit, todayKey);
  const todayFrozen = isFrozenOn(habit, todayKey);

  let completedLast30Days = 0;
  for (let i = 0; i < 30; i += 1) {
    if (isCompletedOn(habit, addDaysLocal(todayKey, -i))) {
      completedLast30Days += 1;
    }
  }

  if (habit.schedule === 'weekly') {
    const targetWeeks = Math.max(1, Math.min(7, habit.timesPerWeek));
    const thisMonday = getMondayKey(todayKey);
    const weekHit = (mondayKey: string) => {
      let hits = 0;
      let frozen = 0;
      for (let d = 0; d < 7; d += 1) {
        const k = addDaysLocal(mondayKey, d);
        if (isCompletedOn(habit, k)) hits += 1;
        else if (isFrozenOn(habit, k)) frozen += 1;
      }
      return { met: hits >= targetWeeks, savedByFreeze: frozen > 0 && hits + frozen >= targetWeeks };
    };

    let currentStreak = 0;
    let cursor = thisMonday;
    const thisRes = weekHit(cursor);
    if (thisRes.met) {
      currentStreak += 1;
      cursor = addDaysLocal(cursor, -7);
    } else {
      cursor = addDaysLocal(cursor, -7);
    }
    for (let w = 0; w < 104; w += 1) {
      const res = weekHit(cursor);
      if (res.met) {
        currentStreak += 1;
      } else if (!res.savedByFreeze) {
        break;
      }
      cursor = addDaysLocal(cursor, -7);
    }

    let longestStreak = currentStreak;
    let running = 0;
    for (let w = 104; w >= 0; w -= 1) {
      const res = weekHit(addDaysLocal(thisMonday, -w * 7));
      if (res.met) {
        running += 1;
        if (running > longestStreak) longestStreak = running;
      } else if (!res.savedByFreeze) {
        running = 0;
      }
    }

    return {
      currentStreak,
      longestStreak,
      completedLast30Days,
      todayCount,
      todayDone,
      todayFrozen,
    };
  }

  let currentStreak = 0;
  let started = false;
  for (let offset = 0; offset < 730; offset += 1) {
    const key = addDaysLocal(todayKey, -offset);
    if (!isHabitScheduledOn(habit, key)) continue;
    if (isCompletedOn(habit, key)) {
      currentStreak += 1;
      started = true;
    } else if (isFrozenOn(habit, key)) {
      continue;
    } else if (!started && offset === 0) {
      continue;
    } else {
      break;
    }
  }

  let longestStreak = currentStreak;
  let run = 0;
  for (let offset = 365; offset >= 0; offset -= 1) {
    const key = addDaysLocal(todayKey, -offset);
    if (!isHabitScheduledOn(habit, key)) continue;
    if (isCompletedOn(habit, key)) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else if (!isFrozenOn(habit, key)) {
      run = 0;
    }
  }

  return {
    currentStreak,
    longestStreak,
    completedLast30Days,
    todayCount,
    todayDone,
    todayFrozen,
  };
}

export function buildHabitsCsv(habits: readonly HabitItem[], todayKey: string): string {
  const days: string[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    days.push(addDaysLocal(todayKey, -i));
  }
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['Habit', 'Schedule', 'Target/Day', 'Archived', ...days].map(escape).join(',');
  const rows = habits.map((h) => {
    const cells = [
      h.name,
      h.schedule === 'weekly' ? `${h.timesPerWeek}x/week` : h.schedule,
      String(h.targetPerDay),
      h.archived ? 'Yes' : 'No',
      ...days.map((d) => {
        const entry = h.history[d];
        if (!entry) return '0';
        if (entry.frozen && entry.count < h.targetPerDay) return 'FREEZE';
        return String(entry.count);
      }),
    ];
    return cells.map(escape).join(',');
  });
  return [header, ...rows].join('\r\n');
}

export function buildHabitReminderIcsEvents(
  habits: readonly HabitItem[],
  startDateKey: string,
  weeksCount: number,
  hour: number,
  minute: number
): IcsEvent[] {
  const events: IcsEvent[] = [];
  const totalDays = Math.max(7, Math.min(84, weeksCount * 7));
  const active = habits.filter((h) => !h.archived);

  for (const habit of active) {
    for (let d = 0; d < totalDays; d += 1) {
      const key = addDaysLocal(startDateKey, d);
      if (habit.schedule === 'weekdays' && !isHabitScheduledOn(habit, key)) continue;
      if (habit.schedule === 'weekly' && parseDateKeyLocal(key).getDay() !== 1) continue;
      const dt = parseDateKeyLocal(key);
      dt.setHours(hour, minute, 0, 0);
      events.push({
        uid: `lk-habit-${habit.id}-${key}@localkit.local`,
        summary: habit.schedule === 'weekly' ? `${habit.name} (${habit.timesPerWeek}x this week)` : habit.name,
        description: `Target: ${habit.targetPerDay} check-in(s). Generated locally by LocalKit.`,
        start: dt,
        end: new Date(dt.getTime() + 1800000),
        alarm: 10,
      });
    }
  }
  return events;
}

export function createSampleHabits(todayKey: string): HabitItem[] {
  return [
    {
      id: `habit-water-${Date.now()}`,
      name: 'Morning Walk (20 min)',
      color: '#059669',
      schedule: 'daily',
      weekdays: [1, 2, 3, 4, 5],
      timesPerWeek: 7,
      targetPerDay: 1,
      archived: false,
      createdAt: todayKey,
      history: {
        [addDaysLocal(todayKey, -3)]: { count: 1 },
        [addDaysLocal(todayKey, -2)]: { count: 1 },
        [addDaysLocal(todayKey, -1)]: { count: 0, frozen: true, note: 'Rainy day freeze' },
        [todayKey]: { count: 1 },
      },
    },
    {
      id: `habit-read-${Date.now() + 1}`,
      name: 'Read 20 Pages',
      color: '#2563eb',
      schedule: 'weekdays',
      weekdays: [1, 2, 3, 4, 5],
      timesPerWeek: 5,
      targetPerDay: 1,
      archived: false,
      createdAt: todayKey,
      history: {
        [addDaysLocal(todayKey, -2)]: { count: 1 },
        [addDaysLocal(todayKey, -1)]: { count: 1 },
      },
    },
    {
      id: `habit-gym-${Date.now() + 2}`,
      name: 'Strength Training',
      color: '#d97706',
      schedule: 'weekly',
      weekdays: [1, 3, 5],
      timesPerWeek: 3,
      targetPerDay: 1,
      archived: false,
      createdAt: todayKey,
      history: {
        [addDaysLocal(todayKey, -5)]: { count: 1 },
        [addDaysLocal(todayKey, -2)]: { count: 1 },
        [todayKey]: { count: 1 },
      },
    },
  ];
}
