import {
  CalendarPlus,
  Clock,
  Edit3,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ASSIGNMENT_STATUSES,
  COURSE_COLOR_STYLES,
  computeDeadlineCountdown,
  formatDueAtDisplay,
  type AssignmentPriority,
  type AssignmentStatus,
  type AssignmentTask,
  type DeadlinesViewMode,
} from './types';

interface TaskBoardViewProps {
  tasks: readonly AssignmentTask[];
  viewMode: DeadlinesViewMode;
  nowMs: number;
  activeFocusTaskId: string | null;
  isTimerRunning: boolean;
  onFocusTask: (task: AssignmentTask) => void;
  onStatusChange: (id: string, nextStatus: AssignmentStatus) => void;
  onEdit: (task: AssignmentTask) => void;
  onDelete: (id: string) => void;
  onExportSingleIcs: (task: AssignmentTask) => void;
  onAddInStage: (status: AssignmentStatus) => void;
}

function getCountdownBadgeClass(urgency: ReturnType<typeof computeDeadlineCountdown>['urgency']): string {
  switch (urgency) {
    case 'overdue':
      return 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950';
    case 'urgent':
      return 'border-zinc-400 bg-zinc-100 text-zinc-950 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white';
    case 'soon':
      return 'border-zinc-200/80 bg-[#FAFAFA] text-zinc-800 dark:border-zinc-700/80 dark:bg-[#09090B] dark:text-zinc-200';
    case 'done':
      return 'border-zinc-200/80 bg-zinc-50 text-zinc-500 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400';
    default:
      return 'border-zinc-200/80 bg-white text-zinc-600 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400';
  }
}

function getPriorityBadgeClass(priority: AssignmentPriority): string {
  switch (priority) {
    case 'High':
      return 'border-zinc-900/30 bg-zinc-900 text-white dark:border-zinc-200/40 dark:bg-zinc-100 dark:text-zinc-950';
    case 'Medium':
      return 'border-zinc-300 bg-zinc-100 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200';
    case 'Low':
      return 'border-zinc-200/80 bg-white text-zinc-500 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400';
  }
}

function PomodoroDots({
  completed,
  estimated,
}: {
  completed: number;
  estimated: number;
}) {
  const cap = Math.min(8, Math.max(estimated, completed));
  return (
    <div className="inline-flex items-center gap-1.5">
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: cap }).map((_, idx) => {
          const filled = idx < completed;
          return (
            <span
              key={idx}
              className={`h-2 w-2 rounded-xs border ${
                filled
                  ? 'border-zinc-950 bg-zinc-950 dark:border-white dark:bg-white'
                  : 'border-zinc-300 bg-transparent dark:border-zinc-700'
              }`}
            />
          );
        })}
      </div>
      <span className="font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
        {completed}/{estimated}
      </span>
    </div>
  );
}

export default function TaskBoardView({
  tasks,
  viewMode,
  nowMs,
  activeFocusTaskId,
  isTimerRunning,
  onFocusTask,
  onStatusChange,
  onEdit,
  onDelete,
  onExportSingleIcs,
  onAddInStage,
}: TaskBoardViewProps) {
  if (viewMode === 'board') {
    return (
      <div className="grid gap-3 md:grid-cols-3">
        {ASSIGNMENT_STATUSES.map((status) => {
          const columnTasks = tasks.filter((task) => task.status === status);
          return (
            <div
              key={status}
              className="flex min-w-0 flex-col rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                    {status}
                  </span>
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {columnTasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onAddInStage(status)}
                  aria-label={`Add task in ${status}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                {columnTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 px-3 py-6 text-center font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                    No {status.toLowerCase()} tasks
                  </div>
                ) : (
                  columnTasks.map((task) => {
                    const courseStyle = COURSE_COLOR_STYLES[task.courseColor];
                    const countdown = computeDeadlineCountdown(
                      task.dueAt,
                      task.status,
                      nowMs
                    );
                    const isFocused = activeFocusTaskId === task.id;
                    const isDone = task.status === 'Done';

                    return (
                      <article
                        key={task.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          isFocused
                            ? 'border-zinc-950 bg-zinc-50/70 dark:border-white dark:bg-zinc-900/60'
                            : 'border-zinc-200/80 bg-[#FAFAFA] dark:border-zinc-800/80 dark:bg-[#09090B]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${courseStyle.chipClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${courseStyle.dotClass}`}
                            />
                            <span>{task.course || 'GENERAL'}</span>
                          </span>

                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${getPriorityBadgeClass(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                        </div>

                        <h3
                          className={`mt-2 text-xs font-semibold leading-snug ${
                            isDone
                              ? 'text-zinc-500 line-through dark:text-zinc-400'
                              : 'text-zinc-950 dark:text-white'
                          }`}
                        >
                          {task.title}
                        </h3>

                        {task.notes && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {task.notes}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-readout ${getCountdownBadgeClass(
                              countdown.urgency
                            )}`}
                          >
                            <Clock className="h-2.5 w-2.5" />
                            <span>{countdown.label}</span>
                          </span>
                          <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                            {formatDueAtDisplay(task.dueAt)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">
                          <PomodoroDots
                            completed={task.completedPomodoros}
                            estimated={task.estimatedPomodoros}
                          />

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onFocusTask(task)}
                              className={`inline-flex h-6 items-center gap-1 rounded border px-2 font-mono text-[10px] font-medium transition-colors ${
                                isFocused && isTimerRunning
                                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                  : 'border-zinc-200/80 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-700/80 dark:bg-[#111113] dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:text-white'
                              }`}
                            >
                              {isFocused && isTimerRunning ? (
                                <Pause className="h-2.5 w-2.5" />
                              ) : (
                                <Play className="h-2.5 w-2.5" />
                              )}
                              <span>{isFocused && isTimerRunning ? 'Active' : 'Focus'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onExportSingleIcs(task)}
                              aria-label={`Export ${task.title} to .ics`}
                              title="Export .ics calendar event"
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 bg-white text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <CalendarPlus className="h-3 w-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onEdit(task)}
                              aria-label={`Edit ${task.title}`}
                              title="Edit assignment"
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 bg-white text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2">
                          <select
                            aria-label={`Change status for ${task.title}`}
                            value={task.status}
                            onChange={(e) =>
                              onStatusChange(task.id, e.target.value as AssignmentStatus)
                            }
                            className="h-6 w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 font-mono text-[10px] text-zinc-700 dark:text-zinc-300 outline-none focus:border-zinc-500"
                          >
                            {ASSIGNMENT_STATUSES.map((opt) => (
                              <option key={opt} value={opt}>
                                Status: {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {tasks.map((task) => {
        const courseStyle = COURSE_COLOR_STYLES[task.courseColor];
        const countdown = computeDeadlineCountdown(task.dueAt, task.status, nowMs);
        const isFocused = activeFocusTaskId === task.id;
        const isDone = task.status === 'Done';

        return (
          <article
            key={task.id}
            className={`rounded-xl border p-3.5 transition-colors ${
              isFocused
                ? 'border-zinc-950 bg-white shadow-xs dark:border-white dark:bg-[#111113]'
                : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-[#111113] dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${courseStyle.chipClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${courseStyle.dotClass}`} />
                    <span>{task.course || 'GENERAL'}</span>
                  </span>

                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${getPriorityBadgeClass(
                      task.priority
                    )}`}
                  >
                    {task.priority}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-readout ${getCountdownBadgeClass(
                      countdown.urgency
                    )}`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    <span>{countdown.label}</span>
                  </span>

                  {isFocused && (
                    <span className="inline-flex items-center gap-1 rounded border border-zinc-950 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white dark:border-white dark:bg-white dark:text-zinc-950">
                      Timer Attached
                    </span>
                  )}
                </div>

                <h3
                  className={`text-sm font-semibold tracking-tight ${
                    isDone
                      ? 'text-zinc-500 line-through dark:text-zinc-400'
                      : 'text-zinc-950 dark:text-white'
                  }`}
                >
                  {task.title}
                </h3>

                {task.notes && (
                  <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {task.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
                  <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    Due {formatDueAtDisplay(task.dueAt)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Pomodoros
                    </span>
                    <PomodoroDots
                      completed={task.completedPomodoros}
                      estimated={task.estimatedPomodoros}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                <button
                  type="button"
                  onClick={() => onFocusTask(task)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                    isFocused && isTimerRunning
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 bg-[#FAFAFA] text-zinc-800 hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-700/80 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:text-white'
                  }`}
                >
                  {isFocused && isTimerRunning ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  <span>{isFocused && isTimerRunning ? 'Focusing' : 'Focus'}</span>
                </button>

                <select
                  aria-label={`Change status for ${task.title}`}
                  value={task.status}
                  onChange={(e) =>
                    onStatusChange(task.id, e.target.value as AssignmentStatus)
                  }
                  className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-zinc-500"
                >
                  {ASSIGNMENT_STATUSES.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => onExportSingleIcs(task)}
                  aria-label={`Export ${task.title} to .ics`}
                  title="Download .ics reminder"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-2 font-mono text-[11px] text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <CalendarPlus className="h-3 w-3" />
                  <span>.ics</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  aria-label={`Edit ${task.title}`}
                  title="Edit assignment"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <Edit3 className="h-3 w-3" />
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  aria-label={`Delete ${task.title}`}
                  title="Delete assignment"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-500 transition-colors hover:border-rose-300 hover:text-rose-700 dark:text-zinc-400 dark:hover:border-rose-700 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
