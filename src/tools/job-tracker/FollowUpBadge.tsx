import { computeFollowUpStatus, type JobStatus } from './types';

interface FollowUpBadgeProps {
  followUpDate: string;
  status: JobStatus;
}

export default function FollowUpBadge({ followUpDate, status }: FollowUpBadgeProps) {
  const badge = computeFollowUpStatus(followUpDate, status);

  if (badge.urgency === 'none') {
    if (!followUpDate.trim()) {
      return (
        <span className="font-mono text-[11px] tabular-readout text-zinc-400 dark:text-zinc-500">
          —
        </span>
      );
    }
    return (
      <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
        {followUpDate}
      </span>
    );
  }

  const badgeClass =
    badge.urgency === 'overdue'
      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950 font-semibold'
      : badge.urgency === 'due-soon'
        ? 'border-zinc-400 bg-zinc-200/80 text-zinc-950 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white font-semibold'
        : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-[11px] tabular-readout text-zinc-700 dark:text-zinc-300">
        {followUpDate}
      </span>
      <span
        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-readout ${badgeClass}`}
      >
        {badge.label}
      </span>
    </div>
  );
}
