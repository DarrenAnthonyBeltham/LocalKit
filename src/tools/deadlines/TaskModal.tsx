import { useEffect, useState, type SyntheticEvent } from 'react';
import { CalendarPlus, Trash2, X } from 'lucide-react';
import {
  ASSIGNMENT_PRIORITIES,
  ASSIGNMENT_STATUSES,
  COURSE_COLORS,
  COURSE_COLOR_STYLES,
  clampInt,
  type AssignmentPriority,
  type AssignmentStatus,
  type AssignmentTask,
  type CourseColor,
} from './types';

export interface CoursePreset {
  course: string;
  color: CourseColor;
}

interface TaskModalProps {
  initialTask: AssignmentTask;
  isNew: boolean;
  existingCourses: readonly CoursePreset[];
  onSave: (task: AssignmentTask) => void;
  onDelete?: (id: string) => void;
  onExportIcs: (task: AssignmentTask) => void;
  onClose: () => void;
}

export default function TaskModal({
  initialTask,
  isNew,
  existingCourses,
  onSave,
  onDelete,
  onExportIcs,
  onClose,
}: TaskModalProps) {
  const [draft, setDraft] = useState<AssignmentTask>(initialTask);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setDraft(initialTask);
    setValidationError('');
  }, [initialTask]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const inputClass =
    'w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500 dark:focus:border-zinc-500';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1';

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim()) {
      setValidationError('Assignment title is required.');
      return;
    }
    if (!draft.dueAt.trim()) {
      setValidationError('Due date and time are required.');
      return;
    }

    onSave({
      ...draft,
      title: draft.title.trim(),
      course: draft.course.trim() || 'GENERAL',
      estimatedPomodoros: clampInt(draft.estimatedPomodoros, 1, 40),
      completedPomodoros: clampInt(draft.completedPomodoros, 0, 100),
      notes: draft.notes.trim(),
      updatedAt: new Date().toISOString(),
    });
  }

  const previewStyle = COURSE_COLOR_STYLES[draft.courseColor];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-3 sm:p-5 backdrop-blur-xs dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deadline-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111113]/95 px-5 py-3.5 backdrop-blur-xs">
          <div>
            <h2
              id="deadline-modal-title"
              className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white"
            >
              {isNew ? 'Add Assignment Deadline' : 'Edit Assignment'}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              Saved locally in IndexedDB • 0B transmitted
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment editor"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError && (
            <div className="rounded-lg border border-zinc-950/30 dark:border-white/30 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-950 dark:text-zinc-100">
              {validationError}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className={labelClass}>
              Assignment Title *
            </label>
            <input
              id="task-title"
              type="text"
              required
              placeholder="e.g. Distributed Consensus Paper Summary"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="task-course" className={labelClass}>
                Course Tag
              </label>
              <input
                id="task-course"
                type="text"
                placeholder="e.g. CS 301"
                value={draft.course}
                onChange={(e) => setDraft((prev) => ({ ...prev, course: e.target.value }))}
                className={inputClass}
              />
              {existingCourses.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {existingCourses.map((preset) => {
                    const style = COURSE_COLOR_STYLES[preset.color];
                    return (
                      <button
                        key={preset.course}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            course: preset.course,
                            courseColor: preset.color,
                          }))
                        }
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-opacity hover:opacity-85 ${style.chipClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                        <span>{preset.course}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <span className={labelClass}>Course Chip Color</span>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2">
                {COURSE_COLORS.map((color) => {
                  const style = COURSE_COLOR_STYLES[color];
                  const selected = draft.courseColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, courseColor: color }))}
                      aria-label={`Select ${style.label} course color`}
                      aria-pressed={selected}
                      className={`h-5 w-5 rounded-full transition-transform ${style.swatchClass} ${
                        selected
                          ? 'ring-2 ring-zinc-950 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#09090B] scale-110'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  );
                })}
                <span
                  className={`ml-auto inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${previewStyle.chipClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${previewStyle.dotClass}`} />
                  <span>{draft.course.trim() || 'COURSE'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="task-due" className={labelClass}>
                Due Date &amp; Time *
              </label>
              <input
                id="task-due"
                type="datetime-local"
                required
                value={draft.dueAt}
                onChange={(e) => setDraft((prev) => ({ ...prev, dueAt: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="task-priority" className={labelClass}>
                Priority
              </label>
              <select
                id="task-priority"
                value={draft.priority}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    priority: e.target.value as AssignmentPriority,
                  }))
                }
                className={inputClass}
              >
                {ASSIGNMENT_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-status" className={labelClass}>
                Status
              </label>
              <select
                id="task-status"
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    status: e.target.value as AssignmentStatus,
                  }))
                }
                className={inputClass}
              >
                {ASSIGNMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="task-est-pomos" className={labelClass}>
                Estimated Pomodoros
              </label>
              <input
                id="task-est-pomos"
                type="number"
                min={1}
                max={40}
                value={draft.estimatedPomodoros}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    estimatedPomodoros: clampInt(Number(e.target.value), 1, 40),
                  }))
                }
                className={`${inputClass} font-mono tabular-readout`}
              />
            </div>

            <div>
              <label htmlFor="task-done-pomos" className={labelClass}>
                Completed Pomodoros
              </label>
              <input
                id="task-done-pomos"
                type="number"
                min={0}
                max={100}
                value={draft.completedPomodoros}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    completedPomodoros: clampInt(Number(e.target.value), 0, 100),
                  }))
                }
                className={`${inputClass} font-mono tabular-readout`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="task-notes" className={labelClass}>
              Notes &amp; Submission Checklist
            </label>
            <textarea
              id="task-notes"
              rows={3}
              placeholder="Rubric reminders, submission portal link, or study checkpoints..."
              value={draft.notes}
              onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
            <div className="flex items-center gap-2">
              {!isNew && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(draft.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-rose-300 hover:text-rose-700 dark:text-zinc-400 dark:hover:border-rose-700 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}

              {!isNew && (
                <button
                  type="button"
                  onClick={() => onExportIcs(draft)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Export .ics</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {isNew ? 'Save Assignment' : 'Update Assignment'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
