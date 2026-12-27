import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Download,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { stageHandoffPayload } from '../../lib/transfer';
import WeeklyRollupChart from './WeeklyRollupChart';
import {
  CURRENCIES,
  addDaysIso,
  createInitialTimerSession,
  createInitialTimesheetState,
  createSampleTimesheetState,
  formatCurrency,
  formatDurationHms,
  formatHoursDecimal,
  getTodayIso,
  getWeekBounds,
  normalizeTimesheetState,
  secondsToBillableQty,
  type TimeEntry,
  type TimerSession,
  type TimesheetState,
} from './types';

const ACTIVE_DRAFT_ID = 'timesheet-active-draft';
const TIMER_STORAGE_KEY = 'localkit_timesheet_timer';

type ScopeMode = 'week' | 'all';
type InvoiceGrouping = 'itemized' | 'grouped';

function csvEscape(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function TimesheetWorkbench() {
  const [state, setState] = useState<TimesheetState>(() => createInitialTimesheetState());
  const [hydrated, setHydrated] = useState(false);
  const [timer, setTimer] = useState<TimerSession>(() =>
    createInitialTimerSession(state)
  );
  const [nowMs, setNowMs] = useState(0);

  const [anchorDate, setAnchorDate] = useState('');
  const [scopeMode, setScopeMode] = useState<ScopeMode>('week');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [invoiceGrouping, setInvoiceGrouping] = useState<InvoiceGrouping>('itemized');

  const [manualDate, setManualDate] = useState('');
  const [manualClient, setManualClient] = useState('Nordic Systems AG');
  const [manualProject, setManualProject] = useState('Design System');
  const [manualDescription, setManualDescription] = useState('');
  const [manualHours, setManualHours] = useState(1);
  const [manualMinutes, setManualMinutes] = useState(0);
  const [manualRate, setManualRate] = useState(125);
  const [manualBillable, setManualBillable] = useState(true);

  const [snapshotName, setSnapshotName] = useState('');
  const [savedSnapshots, setSavedSnapshots] = useState<SavedRecord[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const statusTimerRef = useRef<number | null>(null);
  const prevTimerRunKeyRef = useRef('');

  function flashStatus(message: string) {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(message);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
      statusTimerRef.current = null;
    }, 4000);
  }

  useEffect(() => {
    let cancelled = false;
    const today = getTodayIso();
    setAnchorDate((prev) => prev || today);
    setManualDate((prev) => prev || today);
    setNowMs(Date.now());

    try {
      const rawTimer = localStorage.getItem(TIMER_STORAGE_KEY);
      if (rawTimer) {
        const rawParsed: unknown = JSON.parse(rawTimer);
        if (rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)) {
          const parsed = rawParsed as Partial<TimerSession>;
          setTimer((prev) => ({
            ...prev,
            isRunning: Boolean(parsed.isRunning),
            startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
            accumulatedSeconds: Number.isFinite(Number(parsed.accumulatedSeconds))
              ? Math.max(0, Number(parsed.accumulatedSeconds))
              : 0,
            client: typeof parsed.client === 'string' ? parsed.client : prev.client,
            project: typeof parsed.project === 'string' ? parsed.project : prev.project,
            description: typeof parsed.description === 'string' ? parsed.description : prev.description,
            hourlyRate: Number.isFinite(Number(parsed.hourlyRate))
              ? Math.max(0, Number(parsed.hourlyRate))
              : prev.hourlyRate,
            billable: typeof parsed.billable === 'boolean' ? parsed.billable : true,
          }));
        }
      }
    } catch {}

    listRecords('timesheets')
      .then((records) => {
        if (cancelled) return;
        const draft = records.find((rec) => rec.id === ACTIVE_DRAFT_ID);
        if (draft) {
          const restored = normalizeTimesheetState(draft.payload);
          setState(restored);
          setManualClient(restored.defaultClient);
          setManualProject(restored.defaultProject);
          setManualRate(restored.defaultRate);
        }
        setSavedSnapshots(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to read saved timesheets from IndexedDB.');
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const handle = window.setTimeout(() => {
      saveRecord({
        id: ACTIVE_DRAFT_ID,
        category: 'timesheets',
        name: 'Active Timesheet Workspace',
        updatedAt: new Date().toISOString(),
        payload: state,
      }).catch(() => {});
    }, 250);
    return () => window.clearTimeout(handle);
  }, [state, hydrated]);

  useEffect(() => {
    const runKey = `${timer.isRunning}:${timer.startedAtMs}:${timer.accumulatedSeconds}`;
    const immediate = prevTimerRunKeyRef.current !== runKey;
    prevTimerRunKeyRef.current = runKey;
    const write = () => {
      try {
        localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
      } catch {}
    };
    if (immediate) {
      write();
      return;
    }
    const handle = window.setTimeout(write, 200);
    return () => window.clearTimeout(handle);
  }, [timer]);

  useEffect(() => {
    if (!timer.isRunning) return;
    const syncNow = () => setNowMs(Date.now());
    syncNow();
    const interval = window.setInterval(syncNow, 1000);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, [timer.isRunning]);

  const elapsedSeconds = useMemo(() => {
    if (!timer.isRunning || timer.startedAtMs === null) {
      return timer.accumulatedSeconds;
    }
    const delta = Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
    return timer.accumulatedSeconds + delta;
  }, [timer.isRunning, timer.startedAtMs, timer.accumulatedSeconds, nowMs]);

  const weekBounds = useMemo(
    () => (anchorDate ? getWeekBounds(anchorDate) : { startIso: '', endIso: '', days: [] }),
    [anchorDate]
  );

  const { uniqueClients, uniqueProjects } = useMemo(() => {
    const clients = new Set<string>();
    const projects = new Set<string>();
    for (const e of state.entries) {
      const c = e.client.trim();
      const p = e.project.trim();
      if (c) clients.add(c);
      if (p) projects.add(p);
    }
    return {
      uniqueClients: Array.from(clients).sort((a, b) => a.localeCompare(b)),
      uniqueProjects: Array.from(projects).sort((a, b) => a.localeCompare(b)),
    };
  }, [state.entries]);

  const filteredEntries = useMemo(() => {
    return state.entries
      .filter((entry) => {
        if (scopeMode === 'week') {
          if (!weekBounds.startIso || entry.date < weekBounds.startIso || entry.date > weekBounds.endIso) {
            return false;
          }
        }
        if (clientFilter !== 'ALL' && entry.client.trim() !== clientFilter) {
          return false;
        }
        if (projectFilter !== 'ALL' && entry.project.trim() !== projectFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [state.entries, scopeMode, weekBounds, clientFilter, projectFilter]);

  const { billableFiltered, billableFilteredAmount, billableFilteredSeconds } = useMemo(() => {
    const list: TimeEntry[] = [];
    let amount = 0;
    let seconds = 0;
    for (const e of filteredEntries) {
      if (e.billable && e.durationSeconds > 0) {
        list.push(e);
        amount += secondsToBillableQty(e.durationSeconds) * e.hourlyRate;
        seconds += e.durationSeconds;
      }
    }
    return {
      billableFiltered: list,
      billableFilteredAmount: amount,
      billableFilteredSeconds: seconds,
    };
  }, [filteredEntries]);

  const handlePrevWeek = useCallback(() => {
    setAnchorDate((prev) => addDaysIso(prev || getTodayIso(), -7));
  }, []);

  const handleCurrentWeek = useCallback(() => {
    setAnchorDate(getTodayIso());
  }, []);

  const handleNextWeek = useCallback(() => {
    setAnchorDate((prev) => addDaysIso(prev || getTodayIso(), 7));
  }, []);

  const handleSelectClientFilter = useCallback((client: string) => {
    setClientFilter((prev) => (prev === client ? 'ALL' : client));
  }, []);

  function handleClockStartOrResume() {
    setErrorMessage('');
    setNowMs(Date.now());
    setTimer((prev) => ({
      ...prev,
      isRunning: true,
      startedAtMs: Date.now(),
    }));
  }

  function handleClockPause() {
    const currentElapsed = elapsedSeconds;
    setTimer((prev) => ({
      ...prev,
      isRunning: false,
      startedAtMs: null,
      accumulatedSeconds: currentElapsed,
    }));
  }

  function handleClockStopAndLog() {
    const loggedSeconds = elapsedSeconds;
    if (loggedSeconds <= 0) {
      setErrorMessage('Start the stopwatch before logging an entry.');
      return;
    }
    setErrorMessage('');
    const newEntry: TimeEntry = {
      id: crypto.randomUUID(),
      date: getTodayIso(),
      client: timer.client.trim() || state.defaultClient || 'Client',
      project: timer.project.trim() || state.defaultProject || 'General',
      description: timer.description.trim() || 'Tracked work session',
      durationSeconds: loggedSeconds,
      hourlyRate: Math.max(0, Number(timer.hourlyRate) || 0),
      billable: timer.billable,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      entries: [newEntry, ...prev.entries],
    }));
    setTimer((prev) => ({
      ...prev,
      isRunning: false,
      startedAtMs: null,
      accumulatedSeconds: 0,
      description: '',
    }));
    flashStatus(`Logged ${formatDurationHms(loggedSeconds)} for ${newEntry.client}.`);
  }

  function handleClockReset() {
    setTimer((prev) => ({
      ...prev,
      isRunning: false,
      startedAtMs: null,
      accumulatedSeconds: 0,
    }));
  }

  function handleAddManualEntry(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const totalSeconds = Math.max(
      0,
      Math.round((Math.max(0, manualHours) * 60 + Math.max(0, manualMinutes)) * 60)
    );
    if (totalSeconds <= 0) {
      setErrorMessage('Enter a duration greater than 0 minutes.');
      return;
    }
    setErrorMessage('');
    const entry: TimeEntry = {
      id: crypto.randomUUID(),
      date: manualDate || getTodayIso(),
      client: manualClient.trim() || 'Client',
      project: manualProject.trim() || 'General',
      description: manualDescription.trim() || 'Consulting & delivery',
      durationSeconds: totalSeconds,
      hourlyRate: Math.max(0, Number(manualRate) || 0),
      billable: manualBillable,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      entries: [entry, ...prev.entries],
    }));
    setManualDescription('');
    setAnchorDate(entry.date);
    flashStatus(`Added ${formatHoursDecimal(totalSeconds)} entry to ${entry.date}.`);
  }

  function handleDeleteEntry(id: string) {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.filter((item) => item.id !== id),
    }));
  }

  function handleToggleBillable(id: string) {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === id ? { ...item, billable: !item.billable } : item
      ),
    }));
  }

  function handleLoadSampleWeek() {
    setErrorMessage('');
    const sample = createSampleTimesheetState();
    setState(sample);
    setAnchorDate(getTodayIso());
    setClientFilter('ALL');
    setProjectFilter('ALL');
    setManualClient(sample.defaultClient);
    setManualProject(sample.defaultProject);
    setManualRate(sample.defaultRate);
    setTimer((prev) => ({
      ...prev,
      client: sample.defaultClient,
      project: sample.defaultProject,
      hourlyRate: sample.defaultRate,
    }));
    flashStatus('Loaded sample week with 6 time entries.');
  }

  async function handleSaveSnapshot() {
    setErrorMessage('');
    const label =
      snapshotName.trim() ||
      `Timesheet ${weekBounds.startIso} (${formatHoursDecimal(billableFilteredSeconds)})`;
    try {
      await saveRecord({
        id: `ts-snap-${crypto.randomUUID()}`,
        category: 'timesheets',
        name: label,
        updatedAt: new Date().toISOString(),
        payload: state,
      });
      const records = await listRecords('timesheets');
      setSavedSnapshots(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
      setSnapshotName('');
      flashStatus(`Saved "${label}" to IndexedDB.`);
    } catch {
      setErrorMessage('Failed to save timesheet snapshot to IndexedDB.');
    }
  }

  async function handleDeleteSnapshot(id: string) {
    setErrorMessage('');
    try {
      await deleteRecord(id);
      const records = await listRecords('timesheets');
      setSavedSnapshots(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
    } catch {
      setErrorMessage('Failed to delete saved timesheet.');
    }
  }

  function handleExportCsv() {
    setErrorMessage('');
    if (filteredEntries.length === 0) {
      setErrorMessage('No entries in the current view to export.');
      return;
    }
    const header = ['Date', 'Client', 'Project', 'Description', 'Hours', 'Rate', 'Billable', 'Amount', 'Currency'];
    const rows = filteredEntries.map((entry) => {
      const hours = secondsToBillableQty(entry.durationSeconds);
      const amount = entry.billable ? Number((hours * entry.hourlyRate).toFixed(2)) : 0;
      return [
        entry.date,
        entry.client,
        entry.project,
        entry.description,
        hours.toFixed(2),
        entry.hourlyRate.toFixed(2),
        entry.billable ? 'Yes' : 'No',
        amount.toFixed(2),
        state.currency,
      ]
        .map(csvEscape)
        .join(',');
    });
    const csv = [header.map(csvEscape).join(','), ...rows].join('\r\n');
    const bytes = new TextEncoder().encode(csv);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `timesheet-${weekBounds.startIso}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashStatus('Exported timesheet CSV.');
  }

  async function handleSendToInvoice() {
    if (isSending) return;
    if (billableFiltered.length === 0) {
      setErrorMessage('Add at least one billable entry in the current filter before sending to Invoice.');
      return;
    }
    setErrorMessage('');
    setIsSending(true);
    try {
      const clientCounts = new Map<string, number>();
      for (const entry of billableFiltered) {
        const c = entry.client.trim();
        if (c) clientCounts.set(c, (clientCounts.get(c) ?? 0) + entry.durationSeconds);
      }
      const primaryClient =
        clientFilter !== 'ALL'
          ? clientFilter
          : Array.from(clientCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
            state.defaultClient;

      let items: Array<{ description: string; qty: number; rate: number }>;
      if (invoiceGrouping === 'grouped') {
        const grouped = new Map<string, { project: string; rate: number; seconds: number }>();
        for (const entry of billableFiltered) {
          const project = entry.project.trim() || 'Services';
          const key = `${project}::${entry.hourlyRate}`;
          const existing = grouped.get(key) ?? { project, rate: entry.hourlyRate, seconds: 0 };
          existing.seconds += entry.durationSeconds;
          grouped.set(key, existing);
        }
        items = Array.from(grouped.values()).map((g) => ({
          description: `${g.project} — Logged Hours`,
          qty: secondsToBillableQty(g.seconds),
          rate: g.rate,
        }));
      } else {
        items = billableFiltered
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((entry) => ({
            description: `${entry.project ? `[${entry.project}] ` : ''}${entry.description} (${entry.date})`,
            qty: secondsToBillableQty(entry.durationSeconds),
            rate: entry.hourlyRate,
          }));
      }

      const rangeNote =
        scopeMode === 'week'
          ? `Period: ${weekBounds.startIso} to ${weekBounds.endIso} (${formatHoursDecimal(billableFilteredSeconds)} billable).`
          : `Total logged: ${formatHoursDecimal(billableFilteredSeconds)} billable.`;
      const combinedNotes = state.invoiceNotes.trim()
        ? `${state.invoiceNotes.trim()}\n${rangeNote}`
        : rangeNote;

      await stageHandoffPayload(
        'timesheet-to-invoice',
        'invoice-generator',
        {
          clientName: primaryClient,
          currency: state.currency,
          items,
          notes: combinedNotes,
        },
        'timesheet'
      );

      window.location.href = '/tools/invoice-generator';
    } catch {
      setErrorMessage('Failed to stage timesheet handoff payload.');
      setIsSending(false);
    }
  }

  const inputClass =
    'w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600';

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5.5rem)] lg:w-[380px] lg:overflow-y-auto xl:w-[400px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Time Workbench
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {state.entries.length} logs
            </span>
          </div>
          <button
            type="button"
            onClick={handleLoadSampleWeek}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <Sparkles className="h-3 w-3" /> Load Sample Week
          </button>
        </div>

        {(errorMessage || statusMessage) && (
          <div className="space-y-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage('')}
                  aria-label="Dismiss error"
                  className="text-red-500 hover:text-red-700 dark:hover:text-red-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {statusMessage && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <span>{statusMessage}</span>
                <button
                  type="button"
                  onClick={() => setStatusMessage('')}
                  aria-label="Dismiss status"
                  className="text-emerald-600 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <InspectorSection title="Manual Log Entry" defaultOpen>
          <form onSubmit={handleAddManualEntry} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Date
                </label>
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className={`${inputClass} mt-1 font-mono tabular-readout`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Hourly Rate ({state.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={manualRate}
                  onChange={(e) => setManualRate(Math.max(0, Number(e.target.value) || 0))}
                  className={`${inputClass} mt-1 text-right font-mono tabular-readout`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Client Tag
                </label>
                <input
                  value={manualClient}
                  placeholder="Client Name"
                  onChange={(e) => setManualClient(e.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Project Tag
                </label>
                <input
                  value={manualProject}
                  placeholder="Project Name"
                  onChange={(e) => setManualProject(e.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Work Description
              </label>
              <input
                value={manualDescription}
                placeholder="What did you work on?"
                onChange={(e) => setManualDescription(e.target.value)}
                className={`${inputClass} mt-1`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Hours
                </label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="1"
                  value={manualHours}
                  onChange={(e) => setManualHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                  className={`${inputClass} mt-1 text-right font-mono tabular-readout`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Minutes
                </label>
                <input
                  type="number"
                  min="0"
                  max="59"
                  step="1"
                  value={manualMinutes}
                  onChange={(e) =>
                    setManualMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
                  }
                  className={`${inputClass} mt-1 text-right font-mono tabular-readout`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {[
                { label: '15m', h: 0, m: 15 },
                { label: '30m', h: 0, m: 30 },
                { label: '1h', h: 1, m: 0 },
                { label: '2h', h: 2, m: 0 },
                { label: '4h', h: 4, m: 0 },
                { label: '8h', h: 8, m: 0 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setManualHours(preset.h);
                    setManualMinutes(preset.m);
                  }}
                  className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[10px] text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={manualBillable}
                  onChange={(e) => setManualBillable(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-950 dark:accent-white"
                />
                <span>Billable time</span>
              </label>

              <button
                type="submit"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Entry
              </button>
            </div>
          </form>
        </InspectorSection>

        <InspectorSection title="Invoice Handoff Settings" defaultOpen>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Currency
                </label>
                <select
                  value={state.currency}
                  onChange={(e) => setState((prev) => ({ ...prev, currency: e.target.value }))}
                  className={`${inputClass} mt-1 font-mono`}
                >
                  {Object.keys(CURRENCIES).map((c) => (
                    <option key={c} value={c}>
                      {c} ({CURRENCIES[c].trim()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Default Rate
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={state.defaultRate}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      defaultRate: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className={`${inputClass} mt-1 text-right font-mono tabular-readout`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Line Item Grouping
              </label>
              <SegmentedControl<InvoiceGrouping>
                ariaLabel="Invoice line item grouping"
                options={[
                  { value: 'itemized', label: 'Itemized Logs' },
                  { value: 'grouped', label: 'Group by Project' },
                ]}
                value={invoiceGrouping}
                onChange={setInvoiceGrouping}
                className="w-full [&>button]:flex-1"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Invoice Notes
              </label>
              <textarea
                rows={2}
                value={state.invoiceNotes}
                onChange={(e) => setState((prev) => ({ ...prev, invoiceNotes: e.target.value }))}
                className={`${inputClass} mt-1`}
              />
            </div>

            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Ready for Invoice
                </span>
                <span className="font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
                  {billableFiltered.length} entries • {formatHoursDecimal(billableFilteredSeconds)}
                </span>
              </div>
              <p className="mt-1 font-mono text-base font-bold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrency(billableFilteredAmount, state.currency)}
              </p>
              <button
                type="button"
                disabled={isSending || billableFiltered.length === 0}
                onClick={handleSendToInvoice}
                className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <span>{isSending ? 'Staging Handoff...' : 'Send to Invoice'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Saved Timesheets"
          badge={String(savedSnapshots.length)}
          defaultOpen={savedSnapshots.length > 0}
        >
          <div className="space-y-2.5">
            <div className="flex gap-1.5">
              <input
                value={snapshotName}
                placeholder="Snapshot label (optional)"
                onChange={(e) => setSnapshotName(e.target.value)}
                className={inputClass}
              />
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>

            {savedSnapshots.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Active entries auto-save locally. Save named snapshots for weekly archive recall.
              </p>
            ) : (
              <div className="space-y-1.5">
                {savedSnapshots.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const loaded = normalizeTimesheetState(rec.payload);
                        setState(loaded);
                        flashStatus(`Loaded "${rec.name}".`);
                      }}
                      className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {rec.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSnapshot(rec.id)}
                      aria-label={`Delete ${rec.name}`}
                      className="shrink-0 text-[11px] text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </InspectorSection>
      </aside>

      <section className="min-w-0 flex-1 space-y-4">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${
                  timer.isRunning
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200/80 bg-zinc-50 text-zinc-700 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-300'
                }`}
              >
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    Live Stopwatch
                  </span>
                  {timer.isRunning && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Clocked In
                    </span>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-readout text-zinc-950 dark:text-white sm:text-3xl">
                  {formatDurationHms(elapsedSeconds)}
                </p>
              </div>
            </div>

            <div className="grid flex-1 gap-2 sm:grid-cols-2 xl:max-w-xl xl:grid-cols-4">
              <input
                value={timer.client}
                placeholder="Client tag"
                aria-label="Timer client tag"
                onChange={(e) => setTimer((prev) => ({ ...prev, client: e.target.value }))}
                className={inputClass}
              />
              <input
                value={timer.project}
                placeholder="Project tag"
                aria-label="Timer project tag"
                onChange={(e) => setTimer((prev) => ({ ...prev, project: e.target.value }))}
                className={inputClass}
              />
              <input
                value={timer.description}
                placeholder="Task description..."
                aria-label="Timer description"
                onChange={(e) => setTimer((prev) => ({ ...prev, description: e.target.value }))}
                className={`${inputClass} sm:col-span-2 xl:col-span-1`}
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Timer hourly rate"
                  value={timer.hourlyRate}
                  onChange={(e) =>
                    setTimer((prev) => ({
                      ...prev,
                      hourlyRate: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className={`${inputClass} text-right font-mono tabular-readout`}
                />
                <span className="shrink-0 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  /hr
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!timer.isRunning ? (
                <button
                  type="button"
                  onClick={handleClockStartOrResume}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{elapsedSeconds > 0 ? 'Resume' : 'Clock In'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClockPause}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              )}

              <button
                type="button"
                disabled={elapsedSeconds <= 0}
                onClick={handleClockStopAndLog}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <Square className="h-3 w-3" /> Clock Out &amp; Log
              </button>

              {elapsedSeconds > 0 && (
                <button
                  type="button"
                  onClick={handleClockReset}
                  aria-label="Reset stopwatch"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <WeeklyRollupChart
          weekBounds={weekBounds}
          entries={state.entries}
          currency={state.currency}
          onPrevWeek={handlePrevWeek}
          onCurrentWeek={handleCurrentWeek}
          onNextWeek={handleNextWeek}
          onSelectClientFilter={handleSelectClientFilter}
        />

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<ScopeMode>
                ariaLabel="Entry view scope"
                options={[
                  { value: 'week', label: 'Selected Week' },
                  { value: 'all', label: 'All Logs' },
                ]}
                value={scopeMode}
                onChange={setScopeMode}
              />

              <select
                aria-label="Filter by client"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-xs text-zinc-800 dark:text-zinc-200"
              >
                <option value="ALL">All Clients</option>
                {uniqueClients.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-xs text-zinc-800 dark:text-zinc-200"
              >
                <option value="ALL">All Projects</option>
                {uniqueProjects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                disabled={isSending || billableFiltered.length === 0}
                onClick={handleSendToInvoice}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <span>Send to Invoice</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                No time entries in this view
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Clock in with the live stopwatch, log hours manually on the left, or load a sample week.
              </p>
              <button
                type="button"
                onClick={handleLoadSampleWeek}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" /> Load Sample Week
              </button>
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Logged time entries"
              className="table-scroll-region overflow-x-auto"
            >
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Client &amp; Project</th>
                    <th className="px-3 py-2.5 font-semibold">Description</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Duration</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {filteredEntries.map((entry) => {
                    const qtyHours = secondsToBillableQty(entry.durationSeconds);
                    const amount = entry.billable ? qtyHours * entry.hourlyRate : 0;
                    return (
                      <tr
                        key={entry.id}
                        className="transition-colors hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30"
                      >
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
                          {entry.date}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-zinc-950 dark:text-white">
                              {entry.client || '—'}
                            </span>
                            {entry.project && (
                              <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                                {entry.project}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="max-w-[260px] px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                          <span className="line-clamp-2">{entry.description}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-readout text-zinc-900 dark:text-zinc-100">
                          {formatDurationHms(entry.durationSeconds)}
                          <span className="ml-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                            ({qtyHours.toFixed(2)}h)
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-readout text-zinc-600 dark:text-zinc-400">
                          {formatCurrency(entry.hourlyRate, state.currency)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                          {entry.billable ? formatCurrency(amount, state.currency) : 'Non-billable'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleBillable(entry.id)}
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                                entry.billable
                                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                  : 'border-zinc-200/80 text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400'
                              }`}
                            >
                              {entry.billable ? 'Billable' : 'Internal'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry.id)}
                              aria-label="Delete time entry"
                              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
