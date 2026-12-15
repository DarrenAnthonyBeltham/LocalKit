import { downloadIcs, type IcsEvent } from '../../lib/ics';
import { parseDueAtMs, type AssignmentTask } from './types';

function sanitizeFilenameSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'assignment-deadline';
}

export function buildAssignmentIcsEvent(task: AssignmentTask): IcsEvent | null {
  const dueMs = parseDueAtMs(task.dueAt);
  if (dueMs === null) {
    return null;
  }

  const startDate = new Date(dueMs);
  const endDate = new Date(dueMs + 3600000);
  const coursePrefix = task.course.trim() ? `[${task.course.trim()}] ` : '';
  const summary = `${coursePrefix}${task.title.trim() || 'Assignment Deadline'}`;

  const descLines = [
    `Course: ${task.course.trim() || 'General'}`,
    `Priority: ${task.priority}`,
    `Status: ${task.status}`,
    `Pomodoros: ${task.completedPomodoros} / ${task.estimatedPomodoros}`,
  ];
  if (task.notes.trim()) {
    descLines.push(`Notes: ${task.notes.trim()}`);
  }

  return {
    uid: `localkit-deadline-${task.id}@localkit.local`,
    summary,
    description: descLines.join('\n'),
    start: startDate,
    end: endDate,
    allDay: false,
    alarm: {
      minutesBefore: 60,
      description: `Due in 1 hour: ${summary}`,
    },
  };
}

export function exportSingleAssignmentIcs(task: AssignmentTask): boolean {
  const event = buildAssignmentIcsEvent(task);
  if (!event) {
    return false;
  }
  const slug = sanitizeFilenameSlug(`${task.course}-${task.title}`);
  downloadIcs(`${slug}.ics`, event, 'LocalKit Assignment Deadlines');
  return true;
}

export function exportSemesterAssignmentsIcs(tasks: readonly AssignmentTask[]): number {
  const events: IcsEvent[] = [];
  for (const task of tasks) {
    if (task.status === 'Done') continue;
    const event = buildAssignmentIcsEvent(task);
    if (event) {
      events.push(event);
    }
  }
  if (events.length === 0) {
    return 0;
  }
  downloadIcs('localkit-semester-deadlines.ics', events, 'LocalKit Assignment Deadlines');
  return events.length;
}
