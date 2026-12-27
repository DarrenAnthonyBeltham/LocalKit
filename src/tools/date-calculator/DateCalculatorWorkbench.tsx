import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, Copy, Plus, Trash2 } from 'lucide-react';
import { downloadIcs } from '../../lib/ics';
import { SegmentedControl } from '../../components/ui/StudioControls';
import {
  addDurationToDate,
  computeDateDiff,
  computeExactAge,
  parseLocalDate,
  todayLocalDate,
} from './dateMath';

type DateMode = 'age' | 'diff' | 'add' | 'countdown';

const HOLIDAYS_STORAGE_KEY = 'localkit_date_holidays_v1';

const WEEKDAY_BUTTONS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

function loadHolidays(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HOLIDAYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((d): d is string => typeof d === 'string' && parseLocalDate(d) !== null);
  } catch {
    return [];
  }
}

export default function DateCalculatorWorkbench() {
  const [mode, setMode] = useState<DateMode>('age');
  const [today, setToday] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [birthDate, setBirthDate] = useState('1996-05-15');
  const [asOfDate, setAsOfDate] = useState('');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [weekendDays, setWeekendDays] = useState<number[]>([0, 6]);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [newHoliday, setNewHoliday] = useState('');

  const [addStart, setAddStart] = useState('');
  const [addSign, setAddSign] = useState<1 | -1>(1);
  const [addYears, setAddYears] = useState('0');
  const [addMonths, setAddMonths] = useState('1');
  const [addWeeks, setAddWeeks] = useState('0');
  const [addDays, setAddDays] = useState('0');

  const [targetTitle, setTargetTitle] = useState('Project Launch');
  const [targetDate, setTargetDate] = useState('');
  const [targetTime, setTargetTime] = useState('09:00');
  const [allDayTarget, setAllDayTarget] = useState(true);
  const [alarmMinutes, setAlarmMinutes] = useState(1440);
  const [nowTick, setNowTick] = useState(0);

  useEffect(() => {
    const t = todayLocalDate();
    setToday(t);
    setAsOfDate(t);
    setStartDate(t);
    const plus1m = addDurationToDate(t, 0, 1, 0, 0, 1);
    setEndDate(plus1m ? plus1m.resultDate : t);
    setAddStart(t);
    const plus2w = addDurationToDate(t, 0, 0, 2, 0, 1);
    setTargetDate(plus2w ? plus2w.resultDate : t);
    setNowTick(Date.now());
    setHolidays(loadHolidays());
  }, []);

  useEffect(() => {
    if (mode !== 'countdown') return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const holidaySet = useMemo(() => new Set(holidays), [holidays]);

  const ageRes = useMemo(() => computeExactAge(birthDate, asOfDate), [birthDate, asOfDate]);
  const diffRes = useMemo(
    () => computeDateDiff(startDate, endDate, weekendDays, holidaySet),
    [startDate, endDate, weekendDays, holidaySet]
  );
  const addRes = useMemo(
    () =>
      addDurationToDate(
        addStart,
        Number(addYears) || 0,
        Number(addMonths) || 0,
        Number(addWeeks) || 0,
        Number(addDays) || 0,
        addSign
      ),
    [addStart, addYears, addMonths, addWeeks, addDays, addSign]
  );

  const countdownInfo = useMemo(() => {
    const parsed = parseLocalDate(targetDate);
    if (!parsed) return null;
    const [hh, mm] = targetTime.split(':').map((n) => Number(n) || 0);
    const targetMs = allDayTarget
      ? new Date(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0).getTime()
      : new Date(parsed.year, parsed.month - 1, parsed.day, hh, mm, 0).getTime();
    const diffMs = targetMs - nowTick;
    const past = diffMs < 0;
    const absSec = Math.floor(Math.abs(diffMs) / 1000);
    const days = Math.floor(absSec / 86400);
    const hours = Math.floor((absSec % 86400) / 3600);
    const minutes = Math.floor((absSec % 3600) / 60);
    const seconds = absSec % 60;
    return { targetMs, past, days, hours, minutes, seconds };
  }, [targetDate, targetTime, allDayTarget, nowTick]);

  const localTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    } catch {
      return 'Local';
    }
  }, []);

  function toggleWeekendDay(day: number) {
    setWeekendDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  function addHoliday() {
    if (!parseLocalDate(newHoliday) || holidays.includes(newHoliday)) return;
    const next = [...holidays, newHoliday].sort();
    setHolidays(next);
    setNewHoliday('');
    try {
      localStorage.setItem(HOLIDAYS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  function removeHoliday(day: string) {
    const next = holidays.filter((d) => d !== day);
    setHolidays(next);
    try {
      localStorage.setItem(HOLIDAYS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  function handleExportIcs() {
    const parsed = parseLocalDate(targetDate);
    if (!parsed) return;
    const summary = targetTitle.trim() || 'Target Event';
    if (allDayTarget) {
      downloadIcs(`${summary.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`, {
        summary,
        start: targetDate,
        allDay: true,
        alarm: alarmMinutes > 0 ? alarmMinutes : undefined,
      });
    } else {
      const [hh, mm] = targetTime.split(':').map((n) => Number(n) || 0);
      const start = new Date(parsed.year, parsed.month - 1, parsed.day, hh, mm, 0);
      downloadIcs(`${summary.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`, {
        summary,
        start,
        end: new Date(start.getTime() + 3600000),
        allDay: false,
        alarm: alarmMinutes > 0 ? alarmMinutes : undefined,
      });
    }
  }

  async function copySummary(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<DateMode>
          value={mode}
          onChange={setMode}
          ariaLabel="Date calculator mode"
          options={[
            { value: 'age', label: 'Age' },
            { value: 'diff', label: 'Date Difference' },
            { value: 'add', label: 'Add / Subtract' },
            { value: 'countdown', label: 'Countdown + .ics' },
          ]}
        />
        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Today: {today} ({localTz})
        </span>
      </div>

      {mode === 'age' && (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Date of birth</span>
              <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">As of date</span>
              <input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
          </section>
          <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 space-y-4">
            {ageRes ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-3xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {ageRes.years}y {ageRes.months}m {ageRes.days}d
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void copySummary(
                        `Age: ${ageRes.years} years, ${ageRes.months} months, ${ageRes.days} days (${ageRes.totalDays.toLocaleString()} total days). Next birthday: ${ageRes.nextBirthdayDate} (${ageRes.daysUntilNextBirthday} days).`
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
                    <p className="font-mono text-[10px] uppercase text-zinc-500">Total Days</p>
                    <p className="font-mono text-lg font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {ageRes.totalDays.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
                    <p className="font-mono text-[10px] uppercase text-zinc-500">Next Birthday</p>
                    <p className="font-mono text-lg font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {ageRes.nextBirthdayDate}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
                    <p className="font-mono text-[10px] uppercase text-zinc-500">Countdown</p>
                    <p className="font-mono text-lg font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                      {ageRes.daysUntilNextBirthday} days
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-red-600 dark:text-red-400">
                Birth date must be valid and on or before the &quot;As of&quot; date.
              </p>
            )}
          </section>
        </div>
      )}

      {mode === 'diff' && (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Start date</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">End date</span>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Weekend days</span>
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_BUTTONS.map((wd) => (
                  <button
                    key={wd.id}
                    type="button"
                    onClick={() => toggleWeekendDay(wd.id)}
                    className={`rounded border px-2 py-1 font-mono text-[11px] ${
                      weekendDays.includes(wd.id)
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {wd.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                Custom holidays (stored locally)
              </span>
              <div className="flex gap-1.5">
                <input type="date" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} className="flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-xs text-zinc-950 dark:text-white" />
                <button
                  type="button"
                  onClick={addHoliday}
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs text-white dark:bg-white dark:text-zinc-950"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {holidays.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {holidays.map((h) => (
                    <span key={h} className="inline-flex items-center gap-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                      {h}
                      <button type="button" onClick={() => removeHoliday(h)} aria-label={`Remove holiday ${h}`}>
                        <Trash2 className="h-2.5 w-2.5 text-zinc-400 hover:text-red-500" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5">
            {diffRes ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase text-zinc-500">Calendar Days</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {diffRes.signedDays >= 0 ? '' : '−'}{diffRes.absDays.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase text-zinc-500">Business Days</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                    {diffRes.businessDays.toLocaleString()}
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">{diffRes.excludedHolidays} holidays excluded</p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase text-zinc-500">Weeks</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {diffRes.weeks}w {diffRes.remainingDaysAfterWeeks}d
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase text-zinc-500">Y / M / D</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {diffRes.yearsApprox}y {diffRes.monthsApprox}m {diffRes.daysRemainder}d
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-red-600 dark:text-red-400">Enter valid start and end dates.</p>
            )}
          </section>
        </div>
      )}

      {mode === 'add' && (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Start date</span>
              <input type="date" value={addStart} onChange={(e) => setAddStart(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
            <SegmentedControl<'add' | 'sub'>
              value={addSign === 1 ? 'add' : 'sub'}
              onChange={(v) => setAddSign(v === 'add' ? 1 : -1)}
              options={[
                { value: 'add', label: 'Add (+)' },
                { value: 'sub', label: 'Subtract (−)' },
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Years</span>
                <input type="number" min="0" value={addYears} onChange={(e) => setAddYears(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Months</span>
                <input type="number" min="0" value={addMonths} onChange={(e) => setAddMonths(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Weeks</span>
                <input type="number" min="0" value={addWeeks} onChange={(e) => setAddWeeks(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Days</span>
                <input type="number" min="0" value={addDays} onChange={(e) => setAddDays(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
            </div>
          </section>
          <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 flex flex-col justify-center gap-2">
            {addRes ? (
              <>
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Resulting Date</p>
                <p className="font-mono text-3xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {addRes.resultDate}
                </p>
                <p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">{addRes.weekdayName}</p>
                {addRes.clampedNote && (
                  <p className="mt-2 rounded border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                    {addRes.clampedNote}
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-red-600">Enter a valid start date.</p>
            )}
          </section>
        </div>
      )}

      {mode === 'countdown' && (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Event title</span>
              <input type="text" value={targetTitle} onChange={(e) => setTargetTitle(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Target date</span>
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Time</span>
                <input type="time" disabled={allDayTarget} value={targetTime} onChange={(e) => setTargetTime(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white disabled:opacity-40" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" checked={allDayTarget} onChange={(e) => setAllDayTarget(e.target.checked)} />
              All-day event (VALUE=DATE in .ics)
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Reminder alarm (minutes before)</span>
              <select value={alarmMinutes} onChange={(e) => setAlarmMinutes(Number(e.target.value))} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white">
                <option value={0}>No alarm</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
                <option value={1440}>1 day before</option>
                <option value={10080}>7 days before</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleExportIcs}
              disabled={!countdownInfo}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Download .ics Reminder
            </button>
          </section>

          <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-6 flex flex-col items-center justify-center text-center">
            {countdownInfo ? (
              <>
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {countdownInfo.past ? 'Elapsed Since' : 'Countdown To'} {targetTitle || 'Target Event'}
                </p>
                <div className="mt-3 grid w-full max-w-md grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                  {[
                    { label: 'Days', val: countdownInfo.days },
                    { label: 'Hours', val: countdownInfo.hours },
                    { label: 'Mins', val: countdownInfo.minutes },
                    { label: 'Secs', val: countdownInfo.seconds },
                  ].map((b) => (
                    <div key={b.label} className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-3 min-w-[64px]">
                      <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {String(b.val).padStart(2, '0')}
                      </p>
                      <p className="font-mono text-[10px] uppercase text-zinc-500">{b.label}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 font-mono text-[11px] text-zinc-500">
                  Timezone: {localTz}
                </p>
              </>
            ) : (
              <p className="text-xs text-red-600">Enter a valid target date.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
