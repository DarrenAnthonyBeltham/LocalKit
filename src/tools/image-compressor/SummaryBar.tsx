import { Trash2 } from 'lucide-react';
import { formatBytes, type ImageItem } from './types';

interface SummaryBarProps {
  items: ImageItem[];
  isPro: boolean;
  freeLimit: number;
  disabled?: boolean;
  onClearAll: () => void;
}

export default function SummaryBar({
  items,
  isPro,
  freeLimit,
  disabled = false,
  onClearAll,
}: SummaryBarProps) {
  if (items.length === 0) return null;

  const totalOriginal = items.reduce((sum, item) => sum + item.originalSize, 0);
  const totalCompressed = items.reduce((sum, item) => sum + item.compressedSize, 0);
  const totalSaved = totalOriginal - totalCompressed;
  const percentSaved =
    totalOriginal > 0 ? Math.round((totalSaved / totalOriginal) * 100) : 0;
  const compressedRatio =
    totalOriginal > 0
      ? Math.min(100, Math.max(0, Math.round((totalCompressed / totalOriginal) * 100)))
      : 0;

  return (
    <section
      aria-label="Total bytes saved summary"
      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Batch Telemetry
          </span>
          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
            {isPro
              ? `${items.length} ${items.length === 1 ? 'asset' : 'assets'}`
              : `${items.length} / ${freeLimit} free`}
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onClearAll}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:text-red-600 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear Batch</span>
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Original
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {formatBytes(totalOriginal)}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Compressed
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {formatBytes(totalCompressed)}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Net Saved
          </p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              totalSaved >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {totalSaved >= 0 ? formatBytes(totalSaved) : `+${formatBytes(Math.abs(totalSaved))}`}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Reduction
          </p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              totalSaved >= 0
                ? 'text-zinc-950 dark:text-white'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {totalSaved >= 0 ? `-${percentSaved}%` : `+${Math.abs(percentSaved)}%`}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-zinc-950 transition-all duration-300 dark:bg-white"
            style={{ width: `${compressedRatio}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
          <span>FOOTPRINT {compressedRatio}%</span>
          <span>
            {totalSaved >= 0
              ? `SAVED ${formatBytes(totalSaved)} (${percentSaved}%)`
              : `INCREASED +${formatBytes(Math.abs(totalSaved))}`}
          </span>
        </div>
      </div>
    </section>
  );
}
