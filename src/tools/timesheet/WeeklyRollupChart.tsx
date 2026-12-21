import { memo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatCurrency,
  formatHoursDecimal,
  type TimeEntry,
  type WeekBounds,
} from './types';

interface WeeklyRollupChartProps {
  weekBounds: WeekBounds;
  entries: TimeEntry[];
  currency: string;
  onPrevWeek: () => void;
  onCurrentWeek: () => void;
  onNextWeek: () => void;
  onSelectClientFilter?: (client: string) => void;
}

function formatRangeTitle(startIso: string, endIso: string): string {
  if (!startIso || !endIso) return '—';
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

function WeeklyRollupChart({
  weekBounds,
  entries,
  currency,
  onPrevWeek,
  onCurrentWeek,
  onNextWeek,
  onSelectClientFilter,
}: WeeklyRollupChartProps) {
  const byDay = new Map<string, { billableSeconds: number; nonBillableSeconds: number }>();
  const weekEntries: TimeEntry[] = [];
  let totalSeconds = 0;
  let billableSeconds = 0;
  let billableAmount = 0;

  const hasBounds = Boolean(weekBounds.startIso && weekBounds.endIso);
  for (const entry of entries) {
    if (!hasBounds || entry.date < weekBounds.startIso || entry.date > weekBounds.endIso) {
      continue;
    }
    weekEntries.push(entry);
    totalSeconds += entry.durationSeconds;
    let bucket = byDay.get(entry.date);
    if (!bucket) {
      bucket = { billableSeconds: 0, nonBillableSeconds: 0 };
      byDay.set(entry.date, bucket);
    }
    if (entry.billable) {
      billableSeconds += entry.durationSeconds;
      billableAmount += (entry.durationSeconds / 3600) * entry.hourlyRate;
      bucket.billableSeconds += entry.durationSeconds;
    } else {
      bucket.nonBillableSeconds += entry.durationSeconds;
    }
  }

  let maxDayHours = 8;
  const dayTotals = weekBounds.days.map((day) => {
    const bucket = byDay.get(day.iso);
    const dayBillable = bucket?.billableSeconds ?? 0;
    const dayNonBillable = bucket?.nonBillableSeconds ?? 0;
    const dayTotal = dayBillable + dayNonBillable;
    const dayCeilHours = Math.ceil(dayTotal / 3600);
    if (dayCeilHours > maxDayHours) maxDayHours = dayCeilHours;
    return {
      ...day,
      billableSeconds: dayBillable,
      nonBillableSeconds: dayNonBillable,
      totalSeconds: dayTotal,
    };
  });

  const nonBillableSeconds = Math.max(0, totalSeconds - billableSeconds);

  const projectMap = new Map<
    string,
    { key: string; client: string; project: string; seconds: number; billableAmount: number }
  >();
  for (const entry of weekEntries) {
    const clientName = entry.client.trim() || 'Unassigned Client';
    const projectName = entry.project.trim() || 'General';
    const key = `${clientName}::${projectName}`;
    const existing = projectMap.get(key) ?? {
      key,
      client: clientName,
      project: projectName,
      seconds: 0,
      billableAmount: 0,
    };
    existing.seconds += entry.durationSeconds;
    if (entry.billable) {
      existing.billableAmount += (entry.durationSeconds / 3600) * entry.hourlyRate;
    }
    projectMap.set(key, existing);
  }
  const projectRows = Array.from(projectMap.values()).sort((a, b) => b.seconds - a.seconds);

  return (
    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Weekly Rollup
          </span>
          <span className="font-mono text-xs font-medium tabular-readout text-zinc-950 dark:text-white">
            {formatRangeTitle(weekBounds.startIso, weekBounds.endIso)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Previous week"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCurrentWeek}
            className="inline-flex h-7 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            This Week
          </button>
          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Next week"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-200/80 dark:bg-zinc-800/80 sm:grid-cols-4">
        <div className="bg-white dark:bg-[#111113] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Week Total
          </p>
          <p className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
            {formatHoursDecimal(totalSeconds)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111113] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Billable Hours
          </p>
          <p className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
            {formatHoursDecimal(billableSeconds)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111113] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Non-Billable
          </p>
          <p className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-600 dark:text-zinc-400">
            {formatHoursDecimal(nonBillableSeconds)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111113] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Billable Value
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-readout text-zinc-950 dark:text-white">
            {formatCurrency(billableAmount, currency)}
          </p>
        </div>
      </div>

      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Daily Distribution (Scale: 0–{maxDayHours}h)
          </span>
          <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-950 dark:bg-white" />
              Billable
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-300 dark:bg-zinc-700" />
              Non-Billable
            </span>
          </div>
        </div>

        <div className="relative grid grid-cols-7 gap-2 pt-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-5 bottom-10 flex flex-col justify-between"
          >
            <div className="border-t border-dashed border-zinc-200/80 dark:border-zinc-800/80" />
            <div className="border-t border-dashed border-zinc-200/80 dark:border-zinc-800/80" />
            <div className="border-t border-zinc-200/80 dark:border-zinc-800/80" />
          </div>

          {dayTotals.map((day) => {
            const totalHours = day.totalSeconds / 3600;
            const billableHours = day.billableSeconds / 3600;
            const nonBillableHours = day.nonBillableSeconds / 3600;
            const billablePct = Math.min(100, (billableHours / maxDayHours) * 100);
            const nonBillablePct = Math.min(
              100 - billablePct,
              (nonBillableHours / maxDayHours) * 100
            );

            return (
              <div key={day.iso} className="relative z-10 flex flex-col items-center">
                <div className="flex h-32 w-full max-w-[44px] flex-col justify-end">
                  <span className="mb-1 text-center font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                    {totalHours > 0 ? totalHours.toFixed(1) : '—'}
                  </span>
                  <div className="flex h-24 w-full flex-col justify-end overflow-hidden rounded-t-sm bg-zinc-100/70 dark:bg-zinc-900/60">
                    {nonBillablePct > 0 && (
                      <div
                        style={{ height: `${nonBillablePct}%` }}
                        title={`${day.shortLabel}: ${nonBillableHours.toFixed(2)}h non-billable`}
                        className="w-full bg-zinc-300 transition-all dark:bg-zinc-700"
                      />
                    )}
                    {billablePct > 0 && (
                      <div
                        style={{ height: `${billablePct}%` }}
                        title={`${day.shortLabel}: ${billableHours.toFixed(2)}h billable`}
                        className="w-full bg-zinc-950 transition-all dark:bg-white"
                      />
                    )}
                  </div>
                </div>
                <div
                  className={`mt-2 flex flex-col items-center rounded px-1.5 py-0.5 font-mono text-[10px] tabular-readout ${
                    day.isToday
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <span className="font-semibold">{day.shortLabel}</span>
                  <span className="text-[9px] opacity-80">{day.dayNum}</span>
                </div>
              </div>
            );
          })}
        </div>

        {projectRows.length > 0 && (
          <div className="mt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Week Breakdown by Client &amp; Project
            </p>
            <div className="space-y-1.5">
              {projectRows.map((row) => {
                const share = totalSeconds > 0 ? Math.round((row.seconds / totalSeconds) * 100) : 0;
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/60 dark:bg-zinc-900/40 px-3 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {onSelectClientFilter ? (
                        <button
                          type="button"
                          onClick={() => onSelectClientFilter(row.client)}
                          className="truncate font-medium text-zinc-950 hover:underline dark:text-white"
                        >
                          {row.client}
                        </button>
                      ) : (
                        <span className="truncate font-medium text-zinc-950 dark:text-white">
                          {row.client}
                        </span>
                      )}
                      <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                        {row.project}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-readout">
                      <span className="text-zinc-500 dark:text-zinc-400">{share}%</span>
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {formatHoursDecimal(row.seconds)}
                      </span>
                      <span className="min-w-[74px] text-right font-semibold text-zinc-950 dark:text-white">
                        {formatCurrency(row.billableAmount, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(WeeklyRollupChart);
