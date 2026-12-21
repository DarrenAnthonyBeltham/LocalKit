import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Copy,
  Image as ImageIcon,
  Lock,
  Pin,
  Plus,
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
  buildReminderIcsEvents,
  computeCountdown,
  createSampleReminders,
  type ReminderCategory,
  type ReminderEvent,
} from './reminderEngine';

const FREE_REMINDER_LIMIT = 5;

const CATEGORIES: readonly { value: ReminderCategory; label: string }[] = [
  { value: 'exam', label: 'Exam' },
  { value: 'interview', label: 'Interview' },
  { value: 'bill', label: 'Bill' },
  { value: 'renewal', label: 'Renewal' },
  { value: 'trip', label: 'Trip' },
  { value: 'other', label: 'Other' },
];

function defaultFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CountdownRemindersWorkbench() {
  const [events, setEvents] = useState<ReminderEvent[]>([]);
  const [nowMs, setNowMs] = useState(0);
  const [showPast, setShowPast] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [allDay, setAllDay] = useState(true);
  const [category, setCategory] = useState<ReminderCategory>('other');
  const [notes, setNotes] = useState('');
  const [alarmMinutes, setAlarmMinutes] = useState(1440);
  const [yearlyRecurring, setYearlyRecurring] = useState(false);

  const loadEvents = useCallback(async () => {
    try {
      const records = await listRecords('reminders');
      const items = records
        .map((r) => r.payload as ReminderEvent)
        .filter((e) => e && typeof e.id === 'string' && typeof e.title === 'string');
      setEvents(items);
    } catch {
      setError('Could not load saved reminders.');
    }
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    setDate(defaultFutureDate(14));
    setIsPro(getProStatus().isPro);
    void loadEvents();
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('pro-status-changed', onPro);
    };
  }, [loadEvents]);

  const computed = useMemo(
    () => events.map((ev) => computeCountdown(ev, nowMs)),
    [events, nowMs]
  );

  const upcoming = useMemo(
    () =>
      computed
        .filter((c) => !c.isPast)
        .sort((a, b) => a.targetMs - b.targetMs),
    [computed]
  );

  const past = useMemo(
    () =>
      computed
        .filter((c) => c.isPast)
        .sort((a, b) => b.targetMs - a.targetMs),
    [computed]
  );

  const pinnedItem = useMemo(
    () => upcoming.find((c) => c.event.pinned) ?? upcoming[0] ?? null,
    [upcoming]
  );

  async function persistEvent(ev: ReminderEvent) {
    const rec: SavedRecord = {
      id: ev.id,
      category: 'reminders',
      name: ev.title,
      updatedAt: ev.updatedAt,
      payload: ev,
    };
    await saveRecord(rec);
    setEvents((prev) => {
      const idx = prev.findIndex((x) => x.id === ev.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = ev;
        return copy;
      }
      return [ev, ...prev];
    });
  }

  async function handleAdd() {
    if (!title.trim() || !date) {
      setError('Enter both an event title and date.');
      return;
    }
    if (!isPro && events.length >= FREE_REMINDER_LIMIT) {
      openProModal();
      return;
    }
    setError('');
    const ev: ReminderEvent = {
      id: `rem-${Date.now()}`,
      title: title.trim(),
      date,
      time,
      allDay,
      category,
      notes: notes.trim(),
      alarmMinutes,
      yearlyRecurring,
      pinned: false,
      updatedAt: new Date().toISOString(),
    };
    await persistEvent(ev);
    setTitle('');
    setNotes('');
  }

  async function handleLoadSamples() {
    const samples = createSampleReminders();
    const toInsert = isPro ? samples : samples.slice(0, Math.max(0, FREE_REMINDER_LIMIT - events.length));
    if (toInsert.length === 0) {
      openProModal();
      return;
    }
    for (const s of toInsert) {
      await persistEvent(s);
    }
    setNotice(`Added ${toInsert.length} sample reminders.`);
    window.setTimeout(() => setNotice(''), 2500);
  }

  async function handleTogglePin(ev: ReminderEvent) {
    const nextPin = !ev.pinned;
    if (nextPin) {
      for (const other of events) {
        if (other.id !== ev.id && other.pinned) {
          await persistEvent({ ...other, pinned: false, updatedAt: new Date().toISOString() });
        }
      }
    }
    await persistEvent({ ...ev, pinned: nextPin, updatedAt: new Date().toISOString() });
  }

  async function handleDelete(id: string) {
    await deleteRecord(id);
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }

  function exportSingleIcs(ev: ReminderEvent) {
    const icsEvents = buildReminderIcsEvents([ev], 5);
    if (icsEvents.length === 0) return;
    downloadIcs(
      `${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'reminder'}.ics`,
      icsEvents,
      ev.title
    );
  }

  function exportAllIcs() {
    if (!isPro) {
      openProModal();
      return;
    }
    const icsEvents = buildReminderIcsEvents(events, 5);
    if (icsEvents.length === 0) return;
    downloadIcs('localkit-reminders.ics', icsEvents, 'LocalKit Reminders');
    setNotice(`Exported ${icsEvents.length} calendar events (yearly reminders expanded 5 years).`);
    window.setTimeout(() => setNotice(''), 3000);
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    await exportSummaryCardPng({
      title: 'Upcoming Countdowns',
      subtitle: `${upcoming.length} upcoming • ${past.length} past`,
      badge: pinnedItem ? `${pinnedItem.days}D NEXT` : undefined,
      rows: upcoming.slice(0, 10).map((c) => ({
        left: c.event.title,
        middle: `${c.nextOccurrenceDate} • ${c.event.category}`,
        right: `${c.days}d ${c.hours}h`,
        highlight: c.days <= 7 ? 'negative' : 'default',
      })),
      filename: 'localkit-countdowns.png',
    });
  }

  async function copyCountdown(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1400);
    } catch {}
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadSamples()}
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Load Sample Events
          </button>
          <span className="font-mono text-xs text-zinc-500">
            {events.length}{isPro ? '' : `/${FREE_REMINDER_LIMIT}`} saved
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportAllIcs}
            disabled={events.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            {isPro ? <CalendarPlus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            Export All .ics
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={upcoming.length === 0}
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

      {pinnedItem && (
        <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
              Featured Countdown • {pinnedItem.event.category}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-zinc-950 dark:text-white">
              {pinnedItem.event.title}
            </h2>
            <p className="font-mono text-xs text-zinc-500">
              {pinnedItem.nextOccurrenceDate}
              {pinnedItem.event.allDay ? ' (All day)' : ` at ${pinnedItem.event.time}`}
              {pinnedItem.event.yearlyRecurring ? ' • Repeats yearly' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {[
              { l: 'Days', v: pinnedItem.days },
              { l: 'Hrs', v: pinnedItem.hours },
              { l: 'Min', v: pinnedItem.minutes },
              { l: 'Sec', v: pinnedItem.seconds },
            ].map((b) => (
              <div key={b.l} className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2 text-center min-w-[54px]">
                <p className="font-mono text-xl sm:text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {String(b.v).padStart(2, '0')}
                </p>
                <p className="font-mono text-[9px] uppercase text-zinc-500">{b.l}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Add Event Reminder
          </h2>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Passport Renewal"
            className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Time</span>
              <input type="time" disabled={allDay} value={time} onChange={(e) => setTime(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white disabled:opacity-40" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as ReminderCategory)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white">
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">.ics Alarm</span>
              <select value={alarmMinutes} onChange={(e) => setAlarmMinutes(Number(e.target.value))} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white">
                <option value={0}>None</option>
                <option value={60}>1h before</option>
                <option value={1440}>1d before</option>
                <option value={2880}>2d before</option>
                <option value={10080}>7d before</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            All-day event (VALUE=DATE)
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input type="checkbox" checked={yearlyRecurring} onChange={(e) => setYearlyRecurring(e.target.checked)} />
            Repeat yearly (expands 5 years in .ics)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white"
          />
          <button
            type="button"
            onClick={() => void handleAdd()}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
          >
            {!isPro && events.length >= FREE_REMINDER_LIMIT ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Reminder
          </button>
        </aside>

        <section className="space-y-3">
          {upcoming.length === 0 ? (
            <div className="workbench-canvas rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 py-14 text-center text-xs text-zinc-500">
              No upcoming events. Add one on the left or click Load Sample Events.
            </div>
          ) : (
            upcoming.map((item) => (
              <div
                key={item.event.id}
                className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm text-zinc-950 dark:text-white">
                      {item.event.title}
                    </span>
                    <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-500">
                      {item.event.category}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {item.nextOccurrenceDate}
                    {item.event.allDay ? '' : ` • ${item.event.time}`}
                    {item.event.yearlyRecurring ? ' • Yearly' : ''}
                  </p>
                  {item.event.notes && (
                    <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{item.event.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className={`font-mono text-sm font-semibold tabular-readout ${item.days <= 7 ? 'text-red-600 dark:text-red-400' : 'text-zinc-950 dark:text-white'}`}>
                    {item.days}d {String(item.hours).padStart(2, '0')}h {String(item.minutes).padStart(2, '0')}m
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(item.event)}
                    aria-label={`Pin ${item.event.title}`}
                    className={`flex h-7 w-7 items-center justify-center rounded border ${item.event.pinned ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950' : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400'}`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void copyCountdown(
                        item.event.id,
                        `${item.event.title}: ${item.days}d ${item.hours}h remaining (${item.nextOccurrenceDate})`
                      )
                    }
                    aria-label={`Copy countdown for ${item.event.title}`}
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500"
                  >
                    {copiedId === item.event.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSingleIcs(item.event)}
                    aria-label={`Export ${item.event.title} to .ics`}
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.event.id)}
                    aria-label={`Delete ${item.event.title}`}
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}

          {past.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                className="font-mono text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
              >
                {showPast ? 'Hide' : 'Show'} past events ({past.length})
              </button>
              {showPast && (
                <div className="mt-2 space-y-2">
                  {past.map((item) => (
                    <div
                      key={item.event.id}
                      className="rounded-lg border border-zinc-200/60 dark:border-zinc-800/60 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 flex items-center justify-between text-xs opacity-80"
                    >
                      <span>
                        <strong className="text-zinc-900 dark:text-zinc-100">{item.event.title}</strong>
                        <span className="ml-2 font-mono text-[10px] text-zinc-500">{item.nextOccurrenceDate}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-500">{item.days}d ago</span>
                        <button type="button" onClick={() => void handleDelete(item.event.id)} aria-label={`Delete ${item.event.title}`}>
                          <Trash2 className="h-3.5 w-3.5 text-zinc-400 hover:text-red-500" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
