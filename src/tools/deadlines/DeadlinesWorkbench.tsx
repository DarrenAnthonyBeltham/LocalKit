import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Download,
  GraduationCap,
  Lock,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { EmptyWorkbench, SegmentedControl } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord } from '../../lib/storage';
import {
  exportSemesterAssignmentsIcs,
  exportSingleAssignmentIcs,
} from './icsExport';
import PomodoroInspector from './PomodoroInspector';
import { playPomodoroChime } from './sound';
import TaskBoardView from './TaskBoardView';
import TaskModal, { type CoursePreset } from './TaskModal';
import {
  ASSIGNMENT_STATUSES,
  COURSE_COLOR_STYLES,
  DEFAULT_POMODORO_SETTINGS,
  FREE_ACTIVE_TASK_LIMIT,
  computeDeadlineCountdown,
  createEmptyAssignmentTask,
  createSampleDeadlines,
  normalizeAssignmentTask,
  sortAssignments,
  type AssignmentStatus,
  type AssignmentTask,
  type DeadlinesSortMode,
  type DeadlinesViewMode,
  type PomodoroPhase,
  type PomodoroSettings,
} from './types';

type StatusFilter = 'ALL' | AssignmentStatus;

export default function DeadlinesWorkbench() {
  const [tasks, setTasks] = useState<AssignmentTask[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const [viewMode, setViewMode] = useState<DeadlinesViewMode>('list');
  const [sortMode, setSortMode] = useState<DeadlinesSortMode>('due');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [onlyUrgentFilter, setOnlyUrgentFilter] = useState(false);

  const [editingState, setEditingState] = useState<{
    task: AssignmentTask;
    isNew: boolean;
  } | null>(null);

  const [activeFocusTaskId, setActiveFocusTaskId] = useState<string | null>(null);
  const [phase, setPhase] = useState<PomodoroPhase>('work');
  const [isRunning, setIsRunning] = useState(false);
  const [settings, setSettings] = useState<PomodoroSettings>(
    DEFAULT_POMODORO_SETTINGS
  );
  const [remainingSeconds, setRemainingSeconds] = useState(
    DEFAULT_POMODORO_SETTINGS.workMinutes * 60
  );
  const [lastCompletionNotice, setLastCompletionNotice] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const statusTimerRef = useRef<number | null>(null);
  const timerTargetEndMsRef = useRef<number | null>(null);
  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const activeFocusTaskIdRef = useRef(activeFocusTaskId);
  activeFocusTaskIdRef.current = activeFocusTaskId;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  function flashStatus(message: string) {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(message);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
      statusTimerRef.current = null;
    }, 4500);
  }

  const persistTask = useCallback(async (task: AssignmentTask) => {
    await saveRecord({
      id: task.id,
      category: 'assignments',
      name: `${task.course || 'Course'} — ${task.title || 'Assignment'}`,
      updatedAt: task.updatedAt,
      payload: task,
    });
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    setIsPro(getProStatus().isPro);

    let cancelled = false;
    listRecords('assignments')
      .then((records) => {
        if (cancelled) return;
        const normalized = records.map((rec) =>
          normalizeAssignmentTask(rec.payload, rec.id)
        );
        setTasks(normalized);
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load assignments from IndexedDB.');
          setHydrated(true);
        }
      });

    const handleProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handleProChange);

    const countdownInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(countdownInterval);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const handlePhaseComplete = useCallback(async () => {
    const currentPhase = phaseRef.current;
    const currentSettings = settingsRef.current;
    const focusedId = activeFocusTaskIdRef.current;

    if (currentPhase === 'work') {
      if (currentSettings.soundEnabled) {
        void playPomodoroChime('work-complete');
      }

      const targetTask = focusedId
        ? tasksRef.current.find((item) => item.id === focusedId)
        : undefined;

      if (targetTask) {
        const updatedTask: AssignmentTask = {
          ...targetTask,
          completedPomodoros: targetTask.completedPomodoros + 1,
          updatedAt: new Date().toISOString(),
        };
        try {
          await persistTask(updatedTask);
          setTasks((prev) =>
            prev.map((item) => (item.id === updatedTask.id ? updatedTask : item))
          );
        } catch {
          setErrorMessage('Completed Pomodoro, but failed to persist count to IndexedDB.');
        }
        setLastCompletionNotice(
          `Work session complete (+1 Pomodoro on "${updatedTask.title}"). Starting ${currentSettings.breakMinutes}m break.`
        );
      } else {
        setLastCompletionNotice(
          `Work session complete. Starting ${currentSettings.breakMinutes}m break.`
        );
      }

      const breakSeconds = currentSettings.breakMinutes * 60;
      setPhase('break');
      setRemainingSeconds(breakSeconds);
      timerTargetEndMsRef.current = Date.now() + breakSeconds * 1000;
      setIsRunning(true);
      return;
    }

    if (currentSettings.soundEnabled) {
      void playPomodoroChime('break-complete');
    }

    const workSeconds = currentSettings.workMinutes * 60;
    timerTargetEndMsRef.current = null;
    setIsRunning(false);
    setPhase('work');
    setRemainingSeconds(workSeconds);
    setLastCompletionNotice(
      `Break complete. Ready for your next ${currentSettings.workMinutes}m focus session.`
    );
  }, [persistTask]);

  useEffect(() => {
    if (!isRunning) {
      timerTargetEndMsRef.current = null;
      return;
    }

    if (timerTargetEndMsRef.current === null) {
      timerTargetEndMsRef.current = Date.now() + remainingSecondsRef.current * 1000;
    }

    const syncTimer = () => {
      const target = timerTargetEndMsRef.current;
      if (target === null) return;
      const secsLeft = Math.ceil((target - Date.now()) / 1000);
      if (secsLeft <= 0) {
        timerTargetEndMsRef.current = null;
        setRemainingSeconds(0);
        void handlePhaseComplete();
      } else {
        setRemainingSeconds((prev) => (prev === secsLeft ? prev : secsLeft));
      }
    };

    const intervalId = window.setInterval(syncTimer, 250);
    document.addEventListener('visibilitychange', syncTimer);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', syncTimer);
    };
  }, [isRunning, handlePhaseComplete]);

  const activeTaskCount = useMemo(
    () => tasks.filter((task) => task.status !== 'Done').length,
    [tasks]
  );

  const coursePresets = useMemo<CoursePreset[]>(() => {
    const seen = new Map<string, CoursePreset>();
    for (const task of tasks) {
      const name = task.course.trim();
      if (!name || seen.has(name)) continue;
      seen.set(name, { course: name, color: task.courseColor });
    }
    return Array.from(seen.values()).sort((a, b) =>
      a.course.localeCompare(b.course)
    );
  }, [tasks]);

  const countdownMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDeadlineCountdown>>();
    for (const task of tasks) {
      map.set(task.id, computeDeadlineCountdown(task.dueAt, task.status, nowMs));
    }
    return map;
  }, [tasks, nowMs]);

  const metrics = useMemo(() => {
    const byStatus: Record<AssignmentStatus, number> = {
      Todo: 0,
      'In Progress': 0,
      Done: 0,
    };
    let urgentCount = 0;
    let overdueCount = 0;
    let completedPomodoros = 0;
    let estimatedPomodoros = 0;

    for (const task of tasks) {
      byStatus[task.status] += 1;
      completedPomodoros += task.completedPomodoros;
      estimatedPomodoros += task.estimatedPomodoros;

      const countdown = countdownMap.get(task.id);
      if (countdown?.urgency === 'overdue') {
        overdueCount += 1;
        urgentCount += 1;
      } else if (countdown?.urgency === 'urgent') {
        urgentCount += 1;
      }
    }

    return {
      total: tasks.length,
      activeCount: byStatus.Todo + byStatus['In Progress'],
      byStatus,
      urgentCount,
      overdueCount,
      completedPomodoros,
      estimatedPomodoros,
    };
  }, [tasks, countdownMap]);

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matching = tasks.filter((task) => {
      if (statusFilter !== 'ALL' && task.status !== statusFilter) {
        return false;
      }
      if (courseFilter !== 'ALL' && task.course.trim() !== courseFilter) {
        return false;
      }
      if (onlyUrgentFilter) {
        const countdown = countdownMap.get(task.id);
        if (countdown?.urgency !== 'overdue' && countdown?.urgency !== 'urgent') {
          return false;
        }
      }
      if (!query) return true;
      return (
        task.title.toLowerCase().includes(query) ||
        task.course.toLowerCase().includes(query) ||
        task.notes.toLowerCase().includes(query)
      );
    });
    return sortAssignments(matching, sortMode);
  }, [tasks, searchQuery, statusFilter, courseFilter, onlyUrgentFilter, sortMode, countdownMap]);

  const activeFocusTask = useMemo(
    () => tasks.find((task) => task.id === activeFocusTaskId) ?? null,
    [tasks, activeFocusTaskId]
  );

  function openNewModal(defaultStatus: AssignmentStatus = 'Todo') {
    setErrorMessage('');
    if (!isPro && defaultStatus !== 'Done' && activeTaskCount >= FREE_ACTIVE_TASK_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_ACTIVE_TASK_LIMIT} active assignments. Mark an item Done or unlock LocalKit Pro for unlimited tasks.`
      );
      openProModal();
      return;
    }
    setEditingState({
      task: createEmptyAssignmentTask(defaultStatus),
      isNew: true,
    });
  }

  async function handleSaveTask(task: AssignmentTask) {
    setErrorMessage('');
    const existing = tasks.find((item) => item.id === task.id);
    const wasActive = existing ? existing.status !== 'Done' : false;
    const willBeActive = task.status !== 'Done';

    if (!wasActive && willBeActive && !isPro && activeTaskCount >= FREE_ACTIVE_TASK_LIMIT) {
      setErrorMessage(
        `Free tier limit (${FREE_ACTIVE_TASK_LIMIT} active assignments) reached. Unlock Pro for unlimited assignments.`
      );
      openProModal();
      return;
    }

    try {
      await persistTask(task);
      setTasks((prev) => {
        if (existing) {
          return prev.map((item) => (item.id === task.id ? task : item));
        }
        return [task, ...prev];
      });
      setEditingState(null);
      flashStatus(
        existing
          ? `Updated "${task.title}".`
          : `Saved "${task.title}" to IndexedDB.`
      );
    } catch {
      setErrorMessage('Failed to save assignment to IndexedDB.');
    }
  }

  async function handleStatusChange(id: string, nextStatus: AssignmentStatus) {
    setErrorMessage('');
    const target = tasks.find((item) => item.id === id);
    if (!target || target.status === nextStatus) return;

    const wasActive = target.status !== 'Done';
    const willBeActive = nextStatus !== 'Done';
    if (!wasActive && willBeActive && !isPro && activeTaskCount >= FREE_ACTIVE_TASK_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_ACTIVE_TASK_LIMIT} active assignments. Unlock Pro to reactivate this task.`
      );
      openProModal();
      return;
    }

    const updated: AssignmentTask = {
      ...target,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };

    try {
      await persistTask(updated);
      setTasks((prev) => prev.map((item) => (item.id === id ? updated : item)));
      flashStatus(`Moved "${updated.title}" to ${nextStatus}.`);
    } catch {
      setErrorMessage('Failed to update assignment status in IndexedDB.');
    }
  }

  async function handleDeleteTask(id: string) {
    setErrorMessage('');
    const target = tasks.find((item) => item.id === id);
    try {
      await deleteRecord(id);
      setTasks((prev) => prev.filter((item) => item.id !== id));
      if (editingState?.task.id === id) {
        setEditingState(null);
      }
      if (activeFocusTaskId === id) {
        setActiveFocusTaskId(null);
        setIsRunning(false);
        timerTargetEndMsRef.current = null;
      }
      if (target) {
        flashStatus(`Removed "${target.title}".`);
      }
    } catch {
      setErrorMessage('Failed to delete assignment from IndexedDB.');
    }
  }

  async function handleLoadSampleDeadlines() {
    setErrorMessage('');
    const samples = createSampleDeadlines();
    const existingIds = new Set(tasks.map((item) => item.id));
    const freshSamples = samples.filter((item) => !existingIds.has(item.id));

    if (freshSamples.length === 0) {
      flashStatus('Sample deadlines are already loaded.');
      return;
    }

    let toInsert = freshSamples;
    let capped = false;

    if (!isPro) {
      let remainingActiveSlots = Math.max(0, FREE_ACTIVE_TASK_LIMIT - activeTaskCount);
      const selected: AssignmentTask[] = [];
      for (const sample of freshSamples) {
        if (sample.status === 'Done') {
          selected.push(sample);
        } else if (remainingActiveSlots > 0) {
          selected.push(sample);
          remainingActiveSlots -= 1;
        } else {
          capped = true;
        }
      }
      if (selected.length === 0) {
        setErrorMessage(
          `Free tier limit (${FREE_ACTIVE_TASK_LIMIT} active assignments) reached. Unlock Pro for unlimited deadlines.`
        );
        openProModal();
        return;
      }
      toInsert = selected;
    }

    try {
      for (const sample of toInsert) {
        await persistTask(sample);
      }
      setTasks((prev) => [...toInsert, ...prev]);
      if (capped) {
        flashStatus(
          `Loaded ${toInsert.length} sample deadlines (Free cap of ${FREE_ACTIVE_TASK_LIMIT} active tasks reached).`
        );
      } else {
        flashStatus(`Loaded ${toInsert.length} sample course deadlines.`);
      }
    } catch {
      setErrorMessage('Failed to save sample deadlines to IndexedDB.');
    }
  }

  async function handleFocusTask(task: AssignmentTask) {
    setErrorMessage('');
    setLastCompletionNotice('');

    if (activeFocusTaskId === task.id && phase === 'work') {
      if (isRunning) {
        setIsRunning(false);
        timerTargetEndMsRef.current = null;
        return;
      }
      timerTargetEndMsRef.current = Date.now() + remainingSeconds * 1000;
      setIsRunning(true);
      return;
    }

    setActiveFocusTaskId(task.id);
    setPhase('work');
    const workSeconds = settings.workMinutes * 60;
    setRemainingSeconds(workSeconds);
    timerTargetEndMsRef.current = Date.now() + workSeconds * 1000;
    setIsRunning(true);

    if (task.status === 'Todo') {
      const updated: AssignmentTask = {
        ...task,
        status: 'In Progress',
        updatedAt: new Date().toISOString(),
      };
      try {
        await persistTask(updated);
        setTasks((prev) => prev.map((item) => (item.id === task.id ? updated : item)));
      } catch {
        setErrorMessage('Attached timer, but failed to update task status in IndexedDB.');
      }
    }
  }

  function handleToggleRun() {
    setLastCompletionNotice('');
    if (isRunning) {
      setIsRunning(false);
      timerTargetEndMsRef.current = null;
      return;
    }
    const baseSeconds =
      remainingSeconds > 0
        ? remainingSeconds
        : (phase === 'work' ? settings.workMinutes : settings.breakMinutes) * 60;
    setRemainingSeconds(baseSeconds);
    timerTargetEndMsRef.current = Date.now() + baseSeconds * 1000;
    setIsRunning(true);
  }

  function handleResetTimer() {
    setIsRunning(false);
    timerTargetEndMsRef.current = null;
    setLastCompletionNotice('');
    setRemainingSeconds(
      (phase === 'work' ? settings.workMinutes : settings.breakMinutes) * 60
    );
  }

  function handleSelectPhase(nextPhase: PomodoroPhase) {
    setIsRunning(false);
    timerTargetEndMsRef.current = null;
    setLastCompletionNotice('');
    setPhase(nextPhase);
    setRemainingSeconds(
      (nextPhase === 'work' ? settings.workMinutes : settings.breakMinutes) * 60
    );
  }

  function handleSkipPhase() {
    const nextPhase: PomodoroPhase = phase === 'work' ? 'break' : 'work';
    handleSelectPhase(nextPhase);
  }

  function handleUpdateSettings(next: PomodoroSettings) {
    setSettings(next);
    if (!isRunning) {
      setRemainingSeconds(
        (phase === 'work' ? next.workMinutes : next.breakMinutes) * 60
      );
    }
  }

  function handleExportSingleIcs(task: AssignmentTask) {
    setErrorMessage('');
    const exported = exportSingleAssignmentIcs(task);
    if (!exported) {
      setErrorMessage('Set a valid Due Date & Time before exporting an .ics event.');
      return;
    }
    flashStatus(`Exported .ics calendar reminder for "${task.title}".`);
  }

  function handleExportSemesterIcs() {
    setErrorMessage('');
    if (!isPro) {
      setErrorMessage(
        'Bulk semester .ics export requires LocalKit Pro. Single-task .ics export is free on every assignment.'
      );
      openProModal();
      return;
    }
    const count = exportSemesterAssignmentsIcs(tasks);
    if (count === 0) {
      setErrorMessage('No active assignments with due dates found to export.');
      return;
    }
    flashStatus(
      `Exported ${count} active deadline(s) to localkit-semester-deadlines.ics.`
    );
  }

  const atFreeLimit = !isPro && activeTaskCount >= FREE_ACTIVE_TASK_LIMIT;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Active Tasks
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {isPro ? 'PRO · UNLIMITED' : `${metrics.activeCount} / ${FREE_ACTIVE_TASK_LIMIT} FREE`}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
            {metrics.activeCount}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyUrgentFilter((prev) => !prev)}
          aria-pressed={onlyUrgentFilter}
          className={`rounded-xl border px-4 py-3 text-left transition-colors ${
            onlyUrgentFilter
              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
              : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-[#111113] dark:hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                onlyUrgentFilter
                  ? 'text-zinc-300 dark:text-zinc-600'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Due &lt;24h / Overdue
            </span>
            {metrics.overdueCount > 0 && (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-readout ${
                  onlyUrgentFilter
                    ? 'border-zinc-700 bg-zinc-800 text-white dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-950'
                    : 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                }`}
              >
                {metrics.overdueCount} Overdue
              </span>
            )}
          </div>
          <div
            className={`mt-1.5 flex items-baseline justify-between gap-2 font-mono ${
              onlyUrgentFilter ? 'text-white dark:text-zinc-950' : 'text-zinc-950 dark:text-white'
            }`}
          >
            <span className="text-2xl font-semibold tabular-readout">
              {metrics.urgentCount}
            </span>
            <span
              className={`text-[10px] ${
                onlyUrgentFilter
                  ? 'text-zinc-300 dark:text-zinc-600'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {onlyUrgentFilter ? 'Filter active' : 'Click to filter'}
            </span>
          </div>
        </button>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Pomodoros Logged
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {metrics.completedPomodoros}
            </span>
            <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
              of {metrics.estimatedPomodoros} est
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Completed
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {metrics.byStatus.Done}
            </span>
            <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
              {metrics.total} total tasks
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    aria-label="Search assignments"
                    placeholder="Search title, course, notes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] pl-8 pr-7 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <SegmentedControl
                  ariaLabel="Deadlines view mode"
                  value={viewMode}
                  onChange={setViewMode}
                  size="sm"
                  options={[
                    { value: 'list', label: 'List' },
                    { value: 'board', label: 'Board' },
                  ]}
                />

                <select
                  aria-label="Sort assignments"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as DeadlinesSortMode)}
                  className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-zinc-500"
                >
                  <option value="due">Sort: Due Soonest</option>
                  <option value="priority">Sort: Priority</option>
                  <option value="updated">Sort: Recently Updated</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadSampleDeadlines}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Load Sample Deadlines</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportSemesterIcs}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  {isPro ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3 w-3 text-zinc-500" />
                  )}
                  <span>Export Semester .ics</span>
                  {!isPro && (
                    <span className="rounded border border-zinc-200/80 dark:border-zinc-700 px-1 font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400">
                      Pro
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => openNewModal('Todo')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{atFreeLimit ? 'Limit Reached (Pro)' : 'Add Task'}</span>
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  statusFilter === 'ALL'
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>All</span>
                <span className="font-mono text-[10px] tabular-readout opacity-80">
                  {tasks.length}
                </span>
              </button>

              {ASSIGNMENT_STATUSES.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    <span>{status}</span>
                    <span className="font-mono text-[10px] tabular-readout opacity-80">
                      {metrics.byStatus[status]}
                    </span>
                  </button>
                );
              })}

              {coursePresets.length > 0 && (
                <span
                  className="mx-1 h-4 w-px bg-zinc-200/80 dark:bg-zinc-800/80"
                  aria-hidden="true"
                />
              )}

              {coursePresets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCourseFilter('ALL')}
                  className={`inline-flex h-6 items-center rounded-md border px-2 font-mono text-[10px] font-medium transition-colors ${
                    courseFilter === 'ALL'
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  All Courses
                </button>
              )}

              {coursePresets.map((preset) => {
                const style = COURSE_COLOR_STYLES[preset.color];
                const active = courseFilter === preset.course;
                return (
                  <button
                    key={preset.course}
                    type="button"
                    onClick={() =>
                      setCourseFilter((prev) =>
                        prev === preset.course ? 'ALL' : preset.course
                      )
                    }
                    className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 font-mono text-[10px] font-medium transition-all ${
                      style.chipClass
                    } ${
                      active
                        ? 'ring-2 ring-zinc-950 dark:ring-white'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                    <span>{preset.course}</span>
                  </button>
                );
              })}

              {onlyUrgentFilter && (
                <button
                  type="button"
                  onClick={() => setOnlyUrgentFilter(false)}
                  className="ml-auto inline-flex h-6 items-center gap-1 rounded-md border border-zinc-300 dark:border-zinc-700 px-2 font-mono text-[10px] text-zinc-700 dark:text-zinc-300"
                >
                  <CalendarClock className="h-3 w-3" />
                  <span>Urgent Only</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-zinc-950/30 dark:border-white/30 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs text-zinc-950 dark:text-zinc-100"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                aria-label="Dismiss error"
                className="text-zinc-500 hover:text-zinc-950 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {statusMessage && (
            <div
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#111113] px-3.5 py-2 font-mono text-[11px] text-zinc-700 dark:text-zinc-300"
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage('')}
                aria-label="Dismiss status message"
                className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!hydrated ? (
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8 text-center font-mono text-xs text-zinc-500 dark:text-zinc-400">
              Loading assignment deadlines from IndexedDB...
            </div>
          ) : tasks.length === 0 ? (
            <EmptyWorkbench
              icon={<GraduationCap className="h-5 w-5" />}
              title="No assignment deadlines tracked yet"
              description="Organize coursework by color-coded course tags, watch live countdown badges, focus with task-attached Pomodoro sessions, and export reminders to .ics."
              primaryActionLabel="Add Assignment"
              onPrimaryAction={() => openNewModal('Todo')}
              sampleActionLabel="Load Sample Deadlines"
              onLoadSample={handleLoadSampleDeadlines}
              hint={`IndexedDB storage • Free up to ${FREE_ACTIVE_TASK_LIMIT} active tasks • Single .ics export included`}
            />
          ) : filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-6 py-12 text-center">
              <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                No assignments match the active filters
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Clear your search or course/status filters to view all {tasks.length} assignments.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setCourseFilter('ALL');
                  setOnlyUrgentFilter(false);
                }}
                className="mt-4 inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <TaskBoardView
              tasks={filteredTasks}
              viewMode={viewMode}
              nowMs={nowMs}
              activeFocusTaskId={activeFocusTaskId}
              isTimerRunning={isRunning}
              onFocusTask={handleFocusTask}
              onStatusChange={handleStatusChange}
              onEdit={(task) => setEditingState({ task, isNew: false })}
              onDelete={handleDeleteTask}
              onExportSingleIcs={handleExportSingleIcs}
              onAddInStage={(status) => openNewModal(status)}
            />
          )}
        </div>

        <div className="lg:sticky lg:top-16">
          <PomodoroInspector
            activeTask={activeFocusTask}
            phase={phase}
            isRunning={isRunning}
            remainingSeconds={remainingSeconds}
            settings={settings}
            lastCompletionNotice={lastCompletionNotice}
            onToggleRun={handleToggleRun}
            onReset={handleResetTimer}
            onSkipPhase={handleSkipPhase}
            onSelectPhase={handleSelectPhase}
            onUpdateSettings={handleUpdateSettings}
            onDetachTask={() => setActiveFocusTaskId(null)}
            onMarkTaskDone={(id) => void handleStatusChange(id, 'Done')}
          />
        </div>
      </div>

      {editingState && (
        <TaskModal
          initialTask={editingState.task}
          isNew={editingState.isNew}
          existingCourses={coursePresets}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
          onExportIcs={handleExportSingleIcs}
          onClose={() => setEditingState(null)}
        />
      )}
    </div>
  );
}
