import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { playPomodoroChime } from '../deadlines/sound';
import {
  DEFAULT_POMODORO_SETTINGS,
  formatTimerMmSs,
  getNextPhase,
  getPhaseDurationMs,
  loadPomodoroSettings,
  savePomodoroSettings,
  type FocusSessionEntry,
  type PomodoroPhase,
  type PomodoroSettings,
} from './pomodoroEngine';

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function PomodoroTimerWorkbench() {
  const [settings, setSettings] = useState<PomodoroSettings>(DEFAULT_POMODORO_SETTINGS);
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [sessionLabel, setSessionLabel] = useState('Deep work');
  const [running, setRunning] = useState(false);
  const [remainingMs, setRemainingMs] = useState(DEFAULT_POMODORO_SETTINGS.focusMinutes * 60000);
  const [completedCycles, setCompletedCycles] = useState(0);
  const [sessions, setSessions] = useState<FocusSessionEntry[]>([]);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [notice, setNotice] = useState('');

  const targetEndRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const originalTitleRef = useRef<string>('');
  const settingsRef = useRef(settings);
  const phaseRef = useRef(phase);
  const labelRef = useRef(sessionLabel);
  const cyclesRef = useRef(completedCycles);

  settingsRef.current = settings;
  phaseRef.current = phase;
  labelRef.current = sessionLabel;
  cyclesRef.current = completedCycles;

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const recs = await listRecords('focus-sessions');
      const items = recs
        .map((r) => r.payload as FocusSessionEntry)
        .filter((x) => x && typeof x.id === 'string');
      setSessions(items);
    } catch {}
  }, []);

  useEffect(() => {
    originalTitleRef.current = document.title;
    const loaded = loadPomodoroSettings();
    setSettings(loaded);
    setRemainingMs(getPhaseDurationMs('focus', loaded));
    void loadSessions();
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      setNotifEnabled(true);
    }
    return () => {
      releaseWakeLock();
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current;
      }
    };
  }, [loadSessions, releaseWakeLock]);

  const handlePhaseComplete = useCallback(
    async (finishedPhase: PomodoroPhase) => {
      const cfg = settingsRef.current;
      if (!cfg.muted) {
        await playPomodoroChime(finishedPhase === 'focus' ? 'work-complete' : 'break-complete');
      }

      if (
        notifEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(
            finishedPhase === 'focus' ? 'Focus session complete' : 'Break finished',
            {
              body:
                finishedPhase === 'focus'
                  ? `Finished "${labelRef.current || 'Focus'}" (${cfg.focusMinutes}m).`
                  : 'Ready to start your next focus session.',
            }
          );
        } catch {}
      }

      let nextCycles = cyclesRef.current;
      if (finishedPhase === 'focus') {
        nextCycles += 1;
        setCompletedCycles(nextCycles);
        const entry: FocusSessionEntry = {
          id: `focus-${Date.now()}`,
          label: labelRef.current.trim() || 'Focus session',
          phase: 'focus',
          durationMinutes: cfg.focusMinutes,
          completedAt: new Date().toISOString(),
          dateKey: getTodayKey(),
        };
        const record: SavedRecord = {
          id: entry.id,
          category: 'focus-sessions',
          name: entry.label,
          updatedAt: entry.completedAt,
          payload: entry,
        };
        try {
          await saveRecord(record);
          setSessions((prev) => [entry, ...prev]);
        } catch {}
      }

      const nextPhase = getNextPhase(finishedPhase, cyclesRef.current, cfg.cyclesBeforeLongBreak);
      const nextDuration = getPhaseDurationMs(nextPhase, cfg);
      setPhase(nextPhase);
      setRemainingMs(nextDuration);

      const shouldAutoStart = nextPhase === 'focus' ? cfg.autoStartFocus : cfg.autoStartBreaks;
      if (shouldAutoStart) {
        targetEndRef.current = Date.now() + nextDuration;
        setRunning(true);
      } else {
        targetEndRef.current = null;
        setRunning(false);
        releaseWakeLock();
      }
    },
    [notifEnabled, releaseWakeLock]
  );

  useEffect(() => {
    if (!running) {
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current;
      }
      return;
    }

    const tick = () => {
      if (targetEndRef.current === null) return;
      const left = targetEndRef.current - Date.now();
      if (left <= 0) {
        targetEndRef.current = null;
        setRemainingMs(0);
        void handlePhaseComplete(phaseRef.current);
      } else {
        setRemainingMs(left);
        const tag = phaseRef.current === 'focus' ? 'Focus' : 'Break';
        document.title = `${formatTimerMmSs(left)} • ${tag} | LocalKit`;
      }
    };

    const intervalId = window.setInterval(tick, 250);
    const onVisibility = () => tick();
    document.addEventListener('visibilitychange', onVisibility);
    tick();

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, handlePhaseComplete]);

  function updateSetting<K extends keyof PomodoroSettings>(key: K, value: PomodoroSettings[K]) {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      savePomodoroSettings(next);
      if (!running && (key === 'focusMinutes' || key === 'shortBreakMinutes' || key === 'longBreakMinutes')) {
        setRemainingMs(getPhaseDurationMs(phase, next));
      }
      return next;
    });
  }

  function handleStartPause() {
    if (running) {
      if (targetEndRef.current !== null) {
        setRemainingMs(Math.max(0, targetEndRef.current - Date.now()));
      }
      targetEndRef.current = null;
      setRunning(false);
      releaseWakeLock();
      return;
    }
    targetEndRef.current = Date.now() + Math.max(1000, remainingMs);
    setRunning(true);
    void acquireWakeLock();
  }

  function handleReset() {
    targetEndRef.current = null;
    setRunning(false);
    releaseWakeLock();
    setRemainingMs(getPhaseDurationMs(phase, settings));
  }

  function handleSkip() {
    const nextPhase = getNextPhase(phase, completedCycles, settings.cyclesBeforeLongBreak);
    targetEndRef.current = null;
    setRunning(false);
    releaseWakeLock();
    setPhase(nextPhase);
    setRemainingMs(getPhaseDurationMs(nextPhase, settings));
  }

  function selectPhase(nextPhase: PomodoroPhase) {
    targetEndRef.current = null;
    setRunning(false);
    releaseWakeLock();
    setPhase(nextPhase);
    setRemainingMs(getPhaseDurationMs(nextPhase, settings));
  }

  async function toggleNotifications() {
    if (typeof Notification === 'undefined') {
      setNotice('Browser notifications are unavailable in this context.');
      window.setTimeout(() => setNotice(''), 2500);
      return;
    }
    if (notifEnabled) {
      setNotifEnabled(false);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setNotifEnabled(true);
      } else {
        setNotice('Notification permission was denied.');
        window.setTimeout(() => setNotice(''), 2500);
      }
    } catch {
      setNotice('Could not request notification permission.');
    }
  }

  const todayKey = getTodayKey();
  const todayStats = useMemo(() => {
    const todays = sessions.filter((s) => s.dateKey === todayKey);
    return {
      count: todays.length,
      minutes: todays.reduce((sum, s) => sum + s.durationMinutes, 0),
    };
  }, [sessions, todayKey]);

  const totalPhaseMs = getPhaseDurationMs(phase, settings);
  const progress = totalPhaseMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / totalPhaseMs)) : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<PomodoroPhase>
          value={phase}
          onChange={selectPhase}
          ariaLabel="Timer phase"
          options={[
            { value: 'focus', label: 'Focus' },
            { value: 'short-break', label: 'Short Break' },
            { value: 'long-break', label: 'Long Break' },
          ]}
        />
        <div className="flex items-center gap-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">
          <span>
            Today: <strong className="text-zinc-950 dark:text-white tabular-readout">{todayStats.count}</strong> sessions ({todayStats.minutes}m)
          </span>
          {wakeLockActive && (
            <span className="rounded border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
              Screen Awake
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-8 flex flex-col items-center justify-center gap-5">
          <input
            type="text"
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
            placeholder="What are you focusing on?"
            aria-label="Session label"
            className="w-full max-w-xs rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-1.5 text-center text-xs font-medium text-zinc-950 dark:text-white"
          />

          <div className="relative flex h-60 w-60 items-center justify-center">
            <svg className="h-60 w-60 -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                strokeWidth="8"
                className="stroke-zinc-200 dark:stroke-zinc-800"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={`transition-all duration-200 ${
                  phase === 'focus'
                    ? 'stroke-zinc-950 dark:stroke-white'
                    : 'stroke-emerald-600 dark:stroke-emerald-400'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                {phase === 'focus' ? 'Focus' : phase === 'short-break' ? 'Short Break' : 'Long Break'}
              </p>
              <p className="font-mono text-5xl font-semibold tabular-readout tracking-tight text-zinc-950 dark:text-white">
                {formatTimerMmSs(remainingMs)}
              </p>
              <p className="mt-1 font-mono text-[10px] text-zinc-500">
                Cycle {(completedCycles % settings.cyclesBeforeLongBreak) + 1} / {settings.cyclesBeforeLongBreak}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleStartPause}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-zinc-950 px-5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip to next phase"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateSetting('muted', !settings.muted)}
              aria-label={settings.muted ? 'Unmute chime' : 'Mute chime'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
            >
              {settings.muted ? <VolumeX className="h-4 w-4 text-zinc-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void toggleNotifications()}
              aria-label={notifEnabled ? 'Disable notifications' : 'Enable notifications'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
            >
              {notifEnabled ? <Bell className="h-4 w-4 text-emerald-600" /> : <BellOff className="h-4 w-4 text-zinc-400" />}
            </button>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Timer Settings
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Focus (min)</span>
                <input type="number" min={1} max={120} value={settings.focusMinutes} onChange={(e) => updateSetting('focusMinutes', Math.max(1, Math.min(120, Number(e.target.value) || 25)))} className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Short break</span>
                <input type="number" min={1} max={60} value={settings.shortBreakMinutes} onChange={(e) => updateSetting('shortBreakMinutes', Math.max(1, Math.min(60, Number(e.target.value) || 5)))} className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Long break</span>
                <input type="number" min={1} max={90} value={settings.longBreakMinutes} onChange={(e) => updateSetting('longBreakMinutes', Math.max(1, Math.min(90, Number(e.target.value) || 15)))} className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Cycles / long</span>
                <input type="number" min={1} max={10} value={settings.cyclesBeforeLongBreak} onChange={(e) => updateSetting('cyclesBeforeLongBreak', Math.max(1, Math.min(10, Number(e.target.value) || 4)))} className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-zinc-950 dark:text-white" />
              </label>
            </div>
            <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-300">
              <span>Auto-start breaks</span>
              <input type="checkbox" checked={settings.autoStartBreaks} onChange={(e) => updateSetting('autoStartBreaks', e.target.checked)} />
            </label>
            <label className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-300">
              <span>Auto-start focus after break</span>
              <input type="checkbox" checked={settings.autoStartFocus} onChange={(e) => updateSetting('autoStartFocus', e.target.checked)} />
            </label>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Session Log ({sessions.length})
            </h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Completed focus sessions are logged here in IndexedDB.
              </p>
            ) : (
              <ul className="max-h-[240px] overflow-auto divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                {sessions.slice(0, 20).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{s.label}</p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {s.durationMinutes}m • {s.dateKey}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteRecord(s.id);
                        setSessions((prev) => prev.filter((item) => item.id !== s.id));
                      }}
                      aria-label={`Delete ${s.label}`}
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
