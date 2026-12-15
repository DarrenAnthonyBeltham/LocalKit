export const ASSIGNMENT_STATUSES = ['Todo', 'In Progress', 'Done'] as const;

export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_PRIORITIES = ['High', 'Medium', 'Low'] as const;

export type AssignmentPriority = (typeof ASSIGNMENT_PRIORITIES)[number];

export const COURSE_COLORS = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'zinc',
] as const;

export type CourseColor = (typeof COURSE_COLORS)[number];

export type DeadlinesViewMode = 'list' | 'board';

export type DeadlinesSortMode = 'due' | 'priority' | 'updated';

export type PomodoroPhase = 'work' | 'break';

export const FREE_ACTIVE_TASK_LIMIT = 15;

export interface AssignmentTask {
  id: string;
  title: string;
  course: string;
  courseColor: CourseColor;
  dueAt: string;
  priority: AssignmentPriority;
  estimatedPomodoros: number;
  completedPomodoros: number;
  status: AssignmentStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PomodoroSettings {
  workMinutes: number;
  breakMinutes: number;
  soundEnabled: boolean;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  workMinutes: 25,
  breakMinutes: 5,
  soundEnabled: true,
};

export interface CourseColorStyle {
  label: string;
  chipClass: string;
  dotClass: string;
  swatchClass: string;
}

export const COURSE_COLOR_STYLES: Record<CourseColor, CourseColorStyle> = {
  indigo: {
    label: 'Indigo',
    chipClass:
      'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
    swatchClass: 'bg-indigo-600',
  },
  emerald: {
    label: 'Emerald',
    chipClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    swatchClass: 'bg-emerald-600',
  },
  amber: {
    label: 'Amber',
    chipClass:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    swatchClass: 'bg-amber-500',
  },
  rose: {
    label: 'Rose',
    chipClass:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    swatchClass: 'bg-rose-600',
  },
  sky: {
    label: 'Sky',
    chipClass:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
    swatchClass: 'bg-sky-600',
  },
  violet: {
    label: 'Violet',
    chipClass:
      'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-200',
    dotClass: 'bg-violet-600 dark:bg-violet-400',
    swatchClass: 'bg-violet-600',
  },
  zinc: {
    label: 'Slate',
    chipClass:
      'border-zinc-300 bg-zinc-100 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200',
    dotClass: 'bg-zinc-600 dark:bg-zinc-400',
    swatchClass: 'bg-zinc-600',
  },
};

export type CountdownUrgency = 'done' | 'overdue' | 'urgent' | 'soon' | 'scheduled' | 'none';

export interface DeadlineCountdown {
  urgency: CountdownUrgency;
  label: string;
  diffMs: number | null;
}

export function formatLocalDateTimeInput(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function addHoursLocalInput(hoursFromNow: number, fixedHour?: number): string {
  const target = new Date(Date.now() + hoursFromNow * 3600000);
  if (typeof fixedHour === 'number') {
    target.setHours(fixedHour, 59, 0, 0);
  } else {
    target.setSeconds(0, 0);
  }
  return formatLocalDateTimeInput(target);
}

export function parseDueAtMs(dueAt: string): number | null {
  const trimmed = dueAt.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  const ms = parsed.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function formatDueAtDisplay(dueAt: string): string {
  const ms = parseDueAtMs(dueAt);
  if (ms === null) return 'No due date';
  const date = new Date(ms);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeDeadlineCountdown(
  dueAt: string,
  status: AssignmentStatus,
  nowMs: number
): DeadlineCountdown {
  if (status === 'Done') {
    return { urgency: 'done', label: 'Completed', diffMs: null };
  }

  const dueMs = parseDueAtMs(dueAt);
  if (dueMs === null) {
    return { urgency: 'none', label: 'Unscheduled', diffMs: null };
  }

  const diffMs = dueMs - nowMs;

  if (diffMs < 0) {
    const absMinutes = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
    if (absMinutes < 60) {
      return { urgency: 'overdue', label: `Overdue · ${absMinutes}m`, diffMs };
    }
    const absHours = Math.round(absMinutes / 60);
    if (absHours < 48) {
      return { urgency: 'overdue', label: `Overdue · ${absHours}h`, diffMs };
    }
    const absDays = Math.round(absHours / 24);
    return { urgency: 'overdue', label: `Overdue · ${absDays}d`, diffMs };
  }

  const totalMinutes = Math.max(1, Math.round(diffMs / 60000));
  if (totalMinutes < 60) {
    return { urgency: 'urgent', label: `Due in ${totalMinutes}m`, diffMs };
  }

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    return { urgency: 'urgent', label: `Due in ${totalHours}h`, diffMs };
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (days < 3) {
    return {
      urgency: 'soon',
      label: remHours > 0 ? `Due in ${days}d ${remHours}h` : `Due in ${days}d`,
      diffMs,
    };
  }

  return { urgency: 'scheduled', label: `Due in ${days}d`, diffMs };
}

export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return typeof value === 'string' && (ASSIGNMENT_STATUSES as readonly string[]).includes(value);
}

export function isAssignmentPriority(value: unknown): value is AssignmentPriority {
  return typeof value === 'string' && (ASSIGNMENT_PRIORITIES as readonly string[]).includes(value);
}

export function isCourseColor(value: unknown): value is CourseColor {
  return typeof value === 'string' && (COURSE_COLORS as readonly string[]).includes(value);
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function createEmptyAssignmentTask(
  defaultStatus: AssignmentStatus = 'Todo'
): AssignmentTask {
  const now = new Date().toISOString();
  return {
    id: `task-${crypto.randomUUID()}`,
    title: '',
    course: '',
    courseColor: 'indigo',
    dueAt: addHoursLocalInput(48, 23),
    priority: 'Medium',
    estimatedPomodoros: 3,
    completedPomodoros: 0,
    status: defaultStatus,
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeAssignmentTask(raw: unknown, fallbackId?: string): AssignmentTask {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Partial<AssignmentTask>;
  const now = new Date().toISOString();
  return {
    id:
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id
        : fallbackId || `task-${crypto.randomUUID()}`,
    title: typeof rec.title === 'string' ? rec.title : '',
    course: typeof rec.course === 'string' ? rec.course : '',
    courseColor: isCourseColor(rec.courseColor) ? rec.courseColor : 'indigo',
    dueAt: typeof rec.dueAt === 'string' ? rec.dueAt : '',
    priority: isAssignmentPriority(rec.priority) ? rec.priority : 'Medium',
    estimatedPomodoros: clampInt(Number(rec.estimatedPomodoros ?? 2), 1, 40),
    completedPomodoros: clampInt(Number(rec.completedPomodoros ?? 0), 0, 100),
    status: isAssignmentStatus(rec.status) ? rec.status : 'Todo',
    notes: typeof rec.notes === 'string' ? rec.notes : '',
    createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : now,
    updatedAt: typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : now,
  };
}

export function sortAssignments(
  tasks: readonly AssignmentTask[],
  sortMode: DeadlinesSortMode
): AssignmentTask[] {
  const priorityRank: Record<AssignmentPriority, number> = {
    High: 0,
    Medium: 1,
    Low: 2,
  };

  return [...tasks].sort((a, b) => {
    if (sortMode === 'updated') {
      return b.updatedAt.localeCompare(a.updatedAt);
    }

    if (sortMode === 'priority') {
      const aDone = a.status === 'Done' ? 1 : 0;
      const bDone = b.status === 'Done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const pDiff = priorityRank[a.priority] - priorityRank[b.priority];
      if (pDiff !== 0) return pDiff;
    }

    const aDone = a.status === 'Done' ? 1 : 0;
    const bDone = b.status === 'Done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aMs = parseDueAtMs(a.dueAt);
    const bMs = parseDueAtMs(b.dueAt);
    if (aMs !== null && bMs !== null && aMs !== bMs) {
      return aMs - bMs;
    }
    if (aMs !== null && bMs === null) return -1;
    if (aMs === null && bMs !== null) return 1;
    return priorityRank[a.priority] - priorityRank[b.priority];
  });
}

export function createSampleDeadlines(): AssignmentTask[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sample-deadline-os-lab',
      title: 'Virtual Memory Page Allocator Lab',
      course: 'CS 301',
      courseColor: 'indigo',
      dueAt: addHoursLocalInput(5),
      priority: 'High',
      estimatedPomodoros: 4,
      completedPomodoros: 2,
      status: 'In Progress',
      notes: 'Finish TLB eviction edge cases and run valgrind memory leak suite.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-calc-pset',
      title: 'Problem Set 6: Stokes & Divergence',
      course: 'MATH 240',
      courseColor: 'emerald',
      dueAt: addHoursLocalInput(-3),
      priority: 'High',
      estimatedPomodoros: 3,
      completedPomodoros: 2,
      status: 'In Progress',
      notes: 'Verify surface orientation signs on problems 4 and 5 before PDF upload.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-bio-report',
      title: 'CRISPR Assay Methods Lab Report',
      course: 'BIO 205',
      courseColor: 'rose',
      dueAt: addHoursLocalInput(20, 23),
      priority: 'Medium',
      estimatedPomodoros: 3,
      completedPomodoros: 1,
      status: 'Todo',
      notes: 'Plot gel electrophoresis band intensities and cite two primary papers.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-eng-essay',
      title: 'Rhetorical Analysis Draft (1,800w)',
      course: 'ENG 112',
      courseColor: 'amber',
      dueAt: addHoursLocalInput(52, 17),
      priority: 'Medium',
      estimatedPomodoros: 4,
      completedPomodoros: 0,
      status: 'Todo',
      notes: 'Peer review copy due in seminar; include MLA Works Cited page.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-cs-midterm',
      title: 'Concurrency & Deadlocks Practice Exam',
      course: 'CS 301',
      courseColor: 'indigo',
      dueAt: addHoursLocalInput(96, 18),
      priority: 'High',
      estimatedPomodoros: 5,
      completedPomodoros: 0,
      status: 'Todo',
      notes: 'Review dining philosophers, condition variables, and reader-writer locks.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-hist-reading',
      title: 'Primary Source Reading Response #4',
      course: 'HIST 108',
      courseColor: 'violet',
      dueAt: addHoursLocalInput(144, 12),
      priority: 'Low',
      estimatedPomodoros: 2,
      completedPomodoros: 0,
      status: 'Todo',
      notes: '500-word synthesis comparing archival correspondence.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-deadline-math-quiz',
      title: 'Vector Calculus Quiz Prep Sheet',
      course: 'MATH 240',
      courseColor: 'emerald',
      dueAt: addHoursLocalInput(-28, 17),
      priority: 'Low',
      estimatedPomodoros: 2,
      completedPomodoros: 2,
      status: 'Done',
      notes: 'Completed review sheet and submitted scan.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
