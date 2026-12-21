import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Check,
  Download,
  Flame,
  Image as ImageIcon,
  Lock,
  Plus,
  Snowflake,
  Trash2,
} from 'lucide-react';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { downloadIcs } from '../../lib/ics';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import { getProStatus, openProModal } from '../../lib/license';
import {
  addDaysLocal,
  buildHabitReminderIcsEvents,
  buildHabitsCsv,
  computeHabitStreaks,
  createSampleHabits,
  toLocalDateKey,
  type HabitItem,
  type HabitScheduleType,
} from './habitEngine';

const FREE_ACTIVE_LIMIT = 3;
const HABIT_COLORS = ['#059669', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#18181b'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function triggerCsvDownload(csv: string, filename: string) {
  const bytes = new TextEncoder().encode(csv);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function HabitTrackerWorkbench() {
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [todayKey, setTodayKey] = useState('2026-01-01');
  const [selectedDay, setSelectedDay] = useState('2026-01-01');

  const [newName, setNewName] = useState('');
  const [newSchedule, setNewSchedule] = useState<HabitScheduleType>('daily');
  const [newWeekdays, setNewWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [newTimesPerWeek, setNewTimesPerWeek] = useState(3);
  const [newTarget, setNewTarget] = useState(1);
  const [newColor, setNewColor] = useState(HABIT_COLORS[0]);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadHabits = useCallback(async () => {
    try {
      const records = await listRecords('habits');
      const items = records
        .map((r) => r.payload as HabitItem)
        .filter((h) => h && typeof h.id === 'string' && typeof h.name === 'string');
      setHabits(items);
    } catch {
      setError('Could not load habits from local IndexedDB.');
    }
  }, []);

  useEffect(() => {
    const t = toLocalDateKey(new Date());
    setTodayKey(t);
    setSelectedDay(t);
    setIsPro(getProStatus().isPro);
    void loadHabits();
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, [loadHabits]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const visibleHabits = useMemo(
    () => habits.filter((h) => (showArchived ? h.archived : !h.archived)),
    [habits, showArchived]
  );

  const last30Days = useMemo(() => {
    const out: string[] = [];
    for (let i = 29; i >= 0; i -= 1) {
      out.push(addDaysLocal(todayKey, -i));
    }
    return out;
  }, [todayKey]);

  const last7Days = useMemo(() => last30Days.slice(-7), [last30Days]);

  async function saveHabit(habit: HabitItem) {
    const record: SavedRecord = {
      id: habit.id,
      category: 'habits',
      name: habit.name,
      updatedAt: new Date().toISOString(),
      payload: habit,
    };
    await saveRecord(record);
    setHabits((prev) => {
      const idx = prev.findIndex((h) => h.id === habit.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = habit;
        return copy;
      }
      return [habit, ...prev];
    });
  }

  async function handleAddHabit() {
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Enter a habit name first.');
      return;
    }
    if (!isPro && activeHabits.length >= FREE_ACTIVE_LIMIT) {
      openProModal();
      return;
    }
    setError('');
    const item: HabitItem = {
      id: `habit-${Date.now()}`,
      name: trimmed,
      color: newColor,
      schedule: newSchedule,
      weekdays: newWeekdays.length > 0 ? newWeekdays : [1, 2, 3, 4, 5],
      timesPerWeek: Math.max(1, Math.min(7, newTimesPerWeek)),
      targetPerDay: Math.max(1, Math.min(20, newTarget)),
      archived: false,
      createdAt: todayKey,
      history: {},
    };
    await saveHabit(item);
    setNewName('');
  }

  async function handleLoadSamples() {
    const samples = createSampleHabits(todayKey);
    const toInsert = isPro ? samples : samples.slice(0, Math.max(0, FREE_ACTIVE_LIMIT - activeHabits.length));
    if (toInsert.length === 0) {
      openProModal();
      return;
    }
    for (const h of toInsert) {
      await saveHabit(h);
    }
    setNotice(`Added ${toInsert.length} fictional sample habits.`);
    window.setTimeout(() => setNotice(''), 2500);
  }

  async function toggleDayCheckin(habit: HabitItem, dayKey: string) {
    const current = habit.history[dayKey] ?? { count: 0 };
    const nextCount = current.count >= habit.targetPerDay ? 0 : current.count + 1;
    const nextHistory = {
      ...habit.history,
      [dayKey]: { ...current, count: nextCount, frozen: nextCount > 0 ? false : current.frozen },
    };
    await saveHabit({ ...habit, history: nextHistory });
  }

  async function toggleDayFreeze(habit: HabitItem, dayKey: string) {
    const current = habit.history[dayKey] ?? { count: 0 };
    const nextHistory = {
      ...habit.history,
      [dayKey]: { ...current, frozen: !current.frozen },
    };
    await saveHabit({ ...habit, history: nextHistory });
  }

  async function updateDayNote(habit: HabitItem, dayKey: string, note: string) {
    const current = habit.history[dayKey] ?? { count: 0 };
    const nextHistory = {
      ...habit.history,
      [dayKey]: { ...current, note },
    };
    await saveHabit({ ...habit, history: nextHistory });
  }

  async function handleDeleteHabit(id: string) {
    await deleteRecord(id);
    setHabits((prev) => prev.filter((h) => h.id !== id));
  }

  function handleExportCsv() {
    if (habits.length === 0) return;
    triggerCsvDownload(buildHabitsCsv(habits, todayKey), `localkit-habits-${todayKey}.csv`);
  }

  function handleExportIcs() {
    const events = buildHabitReminderIcsEvents(habits, todayKey, 4, 8, 0);
    if (events.length === 0) {
      setError('Add an active habit before exporting reminders.');
      return;
    }
    downloadIcs(`localkit-habits-4w.ics`, events, 'LocalKit Habit Reminders');
    setNotice(`Exported ${events.length} reminder events (next 4 weeks).`);
    window.setTimeout(() => setNotice(''), 2500);
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    const rows = activeHabits.slice(0, 12).map((h) => {
      const s = computeHabitStreaks(h, todayKey);
      return {
        left: h.name,
        middle: `${s.completedLast30Days}/30 days`,
        right: `${s.currentStreak} ${h.schedule === 'weekly' ? 'wk' : 'd'} streak`,
        highlight: s.currentStreak > 0 ? ('positive' as const) : ('default' as const),
      };
    });
    const doneToday = activeHabits.filter((h) => computeHabitStreaks(h, todayKey).todayDone).length;
    await exportSummaryCardPng({
      title: 'Habit Streak Summary',
      subtitle: `As of ${todayKey} • ${activeHabits.length} active habits`,
      badge: `${doneToday}/${activeHabits.length} TODAY`,
      metrics: [
        { label: 'Active Habits', value: String(activeHabits.length) },
        { label: 'Done Today', value: `${doneToday}/${activeHabits.length}`, accent: 'positive' },
        {
          label: 'Best Streak',
          value: String(
            activeHabits.reduce((max, h) => Math.max(max, computeHabitStreaks(h, todayKey).longestStreak), 0)
          ),
        },
      ],
      rows,
      filename: `localkit-habits-${todayKey}.png`,
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`h-8 rounded-md border px-3 text-xs font-medium ${
              !showArchived
                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Active ({activeHabits.length}{isPro ? '' : `/${FREE_ACTIVE_LIMIT}`})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`h-8 rounded-md border px-3 text-xs font-medium ${
              showArchived
                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Archived ({habits.length - activeHabits.length})
          </button>
          <button
            type="button"
            onClick={() => void handleLoadSamples()}
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Load Sample Habits
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={habits.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportIcs}
            disabled={activeHabits.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            <CalendarPlus className="h-3.5 w-3.5" /> .ics (4w)
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={activeHabits.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-950"
          >
            {isPro ? <ImageIcon className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            PNG Card
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[330px_1fr]">
        <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            New Habit
          </h2>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g., Drink 2L water"
            className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Schedule</span>
              <select
                value={newSchedule}
                onChange={(e) => setNewSchedule(e.target.value as HabitScheduleType)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Specific days</option>
                <option value="weekly">X times / week</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Target / day</span>
              <input
                type="number"
                min={1}
                max={20}
                value={newTarget}
                onChange={(e) => setNewTarget(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white"
              />
            </label>
          </div>

          {newSchedule === 'weekdays' && (
            <div className="flex flex-wrap gap-1">
              {WEEKDAY_SHORT.map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() =>
                    setNewWeekdays((prev) =>
                      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                    )
                  }
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                    newWeekdays.includes(idx)
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {newSchedule === 'weekly' && (
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Times per week (1–7)</span>
              <input
                type="number"
                min={1}
                max={7}
                value={newTimesPerWeek}
                onChange={(e) => setNewTimesPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white"
              />
            </label>
          )}

          <div className="flex items-center gap-1.5">
            {HABIT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewColor(hex)}
                aria-label={`Pick color ${hex}`}
                className={`h-5 w-5 rounded-full border-2 ${newColor === hex ? 'border-zinc-950 dark:border-white' : 'border-transparent'}`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleAddHabit()}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
          >
            {!isPro && activeHabits.length >= FREE_ACTIVE_LIMIT ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Habit
          </button>

          <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 space-y-1.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Editing check-in date</span>
              <input
                type="date"
                value={selectedDay}
                max={todayKey}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-xs text-zinc-950 dark:text-white"
              />
            </label>
            <p className="text-[11px] text-zinc-500">
              Freeze (<Snowflake className="inline h-3 w-3" />) marks an explicit skip day so your streak stays intact without counting as completed.
            </p>
          </div>
        </aside>

        <section className="space-y-3">
          {visibleHabits.length === 0 ? (
            <div className="workbench-canvas rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 py-14 text-center text-xs text-zinc-500">
              {showArchived
                ? 'No archived habits.'
                : 'No active habits yet. Add one on the left or click Load Sample Habits.'}
            </div>
          ) : (
            visibleHabits.map((habit) => {
              const stats = computeHabitStreaks(habit, todayKey);
              const selEntry = habit.history[selectedDay] ?? { count: 0 };
              const selDone = selEntry.count >= habit.targetPerDay;
              const unit = habit.schedule === 'weekly' ? 'wk' : 'd';

              return (
                <article
                  key={habit.id}
                  className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: habit.color }}
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                          {habit.name}
                        </h3>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {habit.schedule === 'daily'
                            ? 'Daily'
                            : habit.schedule === 'weekly'
                              ? `${habit.timesPerWeek}×/week`
                              : habit.weekdays.map((d) => WEEKDAY_SHORT[d]).join(', ')}{' '}
                          • Target {habit.targetPerDay}/day
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] tabular-readout text-zinc-900 dark:text-zinc-100">
                        <Flame className="h-3 w-3 text-amber-500" />
                        {stats.currentStreak}{unit} (best {stats.longestStreak}{unit})
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleDayCheckin(habit, selectedDay)}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-medium ${
                          selDone
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        {selEntry.count}/{habit.targetPerDay}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleDayFreeze(habit, selectedDay)}
                        title="Toggle streak freeze day"
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
                          selEntry.frozen
                            ? 'border-sky-500 bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300'
                            : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400'
                        }`}
                      >
                        <Snowflake className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveHabit({ ...habit, archived: !habit.archived })}
                        title={habit.archived ? 'Restore habit' : 'Archive habit'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteHabit(habit.id)}
                        title="Delete habit"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                      <span>30-day heatmap (click a square to select date)</span>
                      <span>{stats.completedLast30Days}/30 completed</span>
                    </div>
                    <div className="grid grid-cols-15 sm:grid-cols-30 gap-1">
                      {last30Days.map((dayKey) => {
                        const entry = habit.history[dayKey];
                        const done = Boolean(entry && entry.count >= habit.targetPerDay);
                        const frozen = Boolean(entry?.frozen && !done);
                        const isSelected = dayKey === selectedDay;
                        return (
                          <button
                            key={dayKey}
                            type="button"
                            onClick={() => setSelectedDay(dayKey)}
                            title={`${dayKey}: ${done ? 'Done' : frozen ? 'Frozen' : `${entry?.count ?? 0}/${habit.targetPerDay}`}`}
                            className={`h-4 w-full rounded-[3px] border transition-transform ${
                              isSelected ? 'ring-1 ring-zinc-950 dark:ring-white scale-110' : 'border-transparent'
                            } ${
                              done
                                ? ''
                                : frozen
                                  ? 'bg-sky-400/70 dark:bg-sky-500/60'
                                  : 'bg-zinc-200/80 dark:bg-zinc-800/90'
                            }`}
                            style={done ? { backgroundColor: habit.color } : undefined}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="font-mono text-[10px] text-zinc-500">7d:</span>
                    {last7Days.map((dayKey) => {
                      const entry = habit.history[dayKey];
                      const done = Boolean(entry && entry.count >= habit.targetPerDay);
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={() => void toggleDayCheckin(habit, dayKey)}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            done
                              ? 'border-transparent text-white'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                          }`}
                          style={done ? { backgroundColor: habit.color } : undefined}
                        >
                          {dayKey.slice(5)}
                        </button>
                      );
                    })}
                    <input
                      type="text"
                      value={selEntry.note ?? ''}
                      onChange={(e) => void updateDayNote(habit, selectedDay, e.target.value)}
                      placeholder={`Note for ${selectedDay}...`}
                      className="flex-1 min-w-[140px] rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 text-[11px] text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
