import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  COURSE_COLOR_STYLES,
  clampInt,
  type AssignmentTask,
  type PomodoroPhase,
  type PomodoroSettings,
} from './types';

interface PomodoroInspectorProps {
  activeTask: AssignmentTask | null;
  phase: PomodoroPhase;
  isRunning: boolean;
  remainingSeconds: number;
  settings: PomodoroSettings;
  lastCompletionNotice: string;
  onToggleRun: () => void;
  onReset: () => void;
  onSkipPhase: () => void;
  onSelectPhase: (phase: PomodoroPhase) => void;
  onUpdateSettings: (next: PomodoroSettings) => void;
  onDetachTask: () => void;
  onMarkTaskDone: (id: string) => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PomodoroInspector({
  activeTask,
  phase,
  isRunning,
  remainingSeconds,
  settings,
  lastCompletionNotice,
  onToggleRun,
  onReset,
  onSkipPhase,
  onSelectPhase,
  onUpdateSettings,
  onDetachTask,
  onMarkTaskDone,
}: PomodoroInspectorProps) {
  const totalPhaseSeconds =
    (phase === 'work' ? settings.workMinutes : settings.breakMinutes) * 60;
  const elapsed = Math.max(0, totalPhaseSeconds - remainingSeconds);
  const progressPct =
    totalPhaseSeconds > 0
      ? Math.min(100, Math.max(0, (elapsed / totalPhaseSeconds) * 100))
      : 0;

  const courseStyle = activeTask
    ? COURSE_COLOR_STYLES[activeTask.courseColor]
    : null;

  return (
    <aside
      aria-label="Task-attached Pomodoro timer"
      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
            Focus Timer
          </span>
          {isRunning && (
            <span className="inline-flex items-center gap-1 rounded border border-zinc-950 bg-zinc-950 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-white dark:border-white dark:bg-white dark:text-zinc-950">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 dark:bg-emerald-600" />
              Live
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings({
              ...settings,
              soundEnabled: !settings.soundEnabled,
            })
          }
          aria-pressed={settings.soundEnabled}
          aria-label={settings.soundEnabled ? 'Mute chime' : 'Enable chime'}
          title={settings.soundEnabled ? 'Chime enabled' : 'Chime muted'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
        >
          {settings.soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      <div className="space-y-4 p-4">
        <div
          role="radiogroup"
          aria-label="Timer phase"
          className="grid grid-cols-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900/80 p-0.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={phase === 'work'}
            onClick={() => onSelectPhase('work')}
            className={`h-7 rounded-md text-xs font-medium transition-colors ${
              phase === 'work'
                ? 'border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#18181B] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            Focus ({settings.workMinutes}m)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={phase === 'break'}
            onClick={() => onSelectPhase('break')}
            className={`h-7 rounded-md text-xs font-medium transition-colors ${
              phase === 'break'
                ? 'border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#18181B] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            Break ({settings.breakMinutes}m)
          </button>
        </div>

        <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-4 py-4 text-center">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            {phase === 'work' ? 'Work Session' : 'Short Break'}
          </div>
          <div
            aria-live="off"
            className="mt-1 font-mono text-4xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white sm:text-[42px]"
          >
            {formatClock(remainingSeconds)}
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-zinc-950 transition-[width] duration-300 dark:bg-white"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Start {phase === 'work' ? 'Focus' : 'Break'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Reset timer"
            title="Reset timer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onSkipPhase}
            aria-label="Switch phase"
            title="Switch to next phase"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Attached Task
            </span>
            {activeTask && (
              <button
                type="button"
                onClick={onDetachTask}
                aria-label="Detach task from timer"
                className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {activeTask ? (
            <div className="mt-2 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {activeTask.course && courseStyle && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${courseStyle.chipClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${courseStyle.dotClass}`} />
                      <span className="truncate">{activeTask.course}</span>
                    </span>
                  )}
                  <p className="mt-1.5 text-xs font-semibold leading-snug text-zinc-950 dark:text-white">
                    {activeTask.title}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">
                <div className="font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-300">
                  {activeTask.completedPomodoros} / {activeTask.estimatedPomodoros} Pomodoros
                </div>
                {activeTask.status !== 'Done' && (
                  <button
                    type="button"
                    onClick={() => onMarkTaskDone(activeTask.id)}
                    className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#111113] px-2 font-mono text-[10px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Mark Done</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Click <span className="font-medium text-zinc-800 dark:text-zinc-200">Focus</span> on any assignment to attach its Pomodoro counter to this timer.
            </p>
          )}
        </div>

        {lastCompletionNotice && (
          <div
            aria-live="polite"
            className="rounded-lg border border-zinc-950/25 dark:border-white/25 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 font-mono text-[11px] text-zinc-800 dark:text-zinc-200"
          >
            {lastCompletionNotice}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
          <div>
            <label
              htmlFor="pomo-work-minutes"
              className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Work (min)
            </label>
            <input
              id="pomo-work-minutes"
              type="number"
              min={1}
              max={90}
              value={settings.workMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  workMinutes: clampInt(Number(e.target.value), 1, 90),
                })
              }
              className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
            />
          </div>

          <div>
            <label
              htmlFor="pomo-break-minutes"
              className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Break (min)
            </label>
            <input
              id="pomo-break-minutes"
              type="number"
              min={1}
              max={30}
              value={settings.breakMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  breakMinutes: clampInt(Number(e.target.value), 1, 30),
                })
              }
              className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
