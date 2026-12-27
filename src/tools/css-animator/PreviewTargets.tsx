import { ArrowUpRight, Check, Layers, X } from 'lucide-react';
import type { PreviewTarget } from './types';

interface PreviewTargetViewProps {
  target: PreviewTarget;
  safeName: string;
  stopCount: number;
}

export default function PreviewTargetView({
  target,
  safeName,
  stopCount,
}: PreviewTargetViewProps) {
  if (target === 'button') {
    return (
      <div className="inline-flex items-center gap-2.5 rounded-lg border border-zinc-950 bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white shadow-sm dark:border-white dark:bg-white dark:text-zinc-950">
        <span>Deploy Build</span>
        <span className="inline-flex items-center gap-0.5 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-200 dark:border-zinc-950/20 dark:bg-zinc-950/10 dark:text-zinc-700">
          <span>⌘↵</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 opacity-75" />
      </div>
    );
  }

  if (target === 'modal') {
    return (
      <div className="w-[272px] max-w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-white">
              <Layers className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="text-xs font-semibold tracking-tight text-zinc-950 dark:text-white">
                Publish Release
              </div>
              <div className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                .{safeName} · {stopCount} stops
              </div>
            </div>
          </div>
          <span className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-400">
            <X className="h-3.5 w-3.5" />
          </span>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
          Promote local build artifacts to edge production with zero server runtime overhead.
        </p>
        <div className="mt-3.5 flex items-center justify-end gap-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
          <span className="rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            Cancel
          </span>
          <span className="rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-white dark:text-zinc-950">
            Confirm
          </span>
        </div>
      </div>
    );
  }

  if (target === 'toast') {
    return (
      <div className="flex w-[276px] max-w-full items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-3.5 py-2.5 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
            <Check className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
              Preset synced locally
            </div>
            <div className="truncate font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
              IndexedDB · 0B uploaded
            </div>
          </div>
        </div>
        <span className="shrink-0 rounded border border-zinc-200 dark:border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
          0.4ms
        </span>
      </div>
    );
  }

  if (target === 'badge') {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3.5 py-1.5 shadow-xs">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <span className="text-xs font-semibold tracking-tight text-zinc-950 dark:text-white">
          System Nominal
        </span>
        <span className="border-l border-zinc-200 dark:border-zinc-800 pl-2 font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
          v2.4.0
        </span>
      </div>
    );
  }

  return (
    <div className="w-[272px] max-w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 shrink-0 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="flex-1 space-y-2">
          <div className="h-2.5 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-2 w-20 rounded bg-zinc-100 dark:bg-zinc-900" />
        </div>
        <div className="h-5 w-10 rounded bg-zinc-100 dark:bg-zinc-900" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-2.5 w-full rounded bg-zinc-200/90 dark:bg-zinc-800/90" />
        <div className="h-2.5 w-5/6 rounded bg-zinc-200/70 dark:bg-zinc-800/70" />
        <div className="h-2.5 w-2/3 rounded bg-zinc-100 dark:bg-zinc-900" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="h-7 rounded-md bg-zinc-100 dark:bg-zinc-900" />
        <div className="h-7 rounded-md bg-zinc-100 dark:bg-zinc-900" />
        <div className="h-7 rounded-md bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
