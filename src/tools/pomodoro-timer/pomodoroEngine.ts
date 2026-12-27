export type PomodoroPhase = 'focus' | 'short-break' | 'long-break';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  muted: boolean;
}

export interface FocusSessionEntry {
  id: string;
  label: string;
  phase: 'focus';
  durationMinutes: number;
  completedAt: string;
  dateKey: string;
}

export const POMODORO_SETTINGS_KEY = 'localkit_pomodoro_settings_v1';

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  muted: false,
};

export function loadPomodoroSettings(): PomodoroSettings {
  if (typeof window === 'undefined') return DEFAULT_POMODORO_SETTINGS;
  try {
    const raw = localStorage.getItem(POMODORO_SETTINGS_KEY);
    if (!raw) return DEFAULT_POMODORO_SETTINGS;
    const rawParsed: unknown = JSON.parse(raw);
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return DEFAULT_POMODORO_SETTINGS;
    }
    const p = rawParsed as Partial<PomodoroSettings>;
    return {
      focusMinutes: clampInt(p.focusMinutes, 1, 120, 25),
      shortBreakMinutes: clampInt(p.shortBreakMinutes, 1, 60, 5),
      longBreakMinutes: clampInt(p.longBreakMinutes, 1, 90, 15),
      cyclesBeforeLongBreak: clampInt(p.cyclesBeforeLongBreak, 1, 10, 4),
      autoStartBreaks: Boolean(p.autoStartBreaks),
      autoStartFocus: Boolean(p.autoStartFocus),
      muted: Boolean(p.muted),
    };
  } catch {
    return DEFAULT_POMODORO_SETTINGS;
  }
}

export function savePomodoroSettings(settings: PomodoroSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(POMODORO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function getPhaseDurationMs(phase: PomodoroPhase, settings: PomodoroSettings): number {
  if (phase === 'focus') return settings.focusMinutes * 60000;
  if (phase === 'short-break') return settings.shortBreakMinutes * 60000;
  return settings.longBreakMinutes * 60000;
}

export function getNextPhase(
  current: PomodoroPhase,
  completedFocusCycles: number,
  cyclesBeforeLongBreak: number
): PomodoroPhase {
  if (current === 'focus') {
    const nextCount = completedFocusCycles + 1;
    if (nextCount % Math.max(1, cyclesBeforeLongBreak) === 0) {
      return 'long-break';
    }
    return 'short-break';
  }
  return 'focus';
}

export function formatTimerMmSs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
