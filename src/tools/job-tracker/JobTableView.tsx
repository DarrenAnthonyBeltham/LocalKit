import { CalendarPlus, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import FollowUpBadge from './FollowUpBadge';
import {
  JOB_STATUSES,
  sanitizeExternalUrl,
  type JobApplication,
  type JobStatus,
} from './types';

interface JobTableViewProps {
  jobs: readonly JobApplication[];
  onEdit: (job: JobApplication) => void;
  onStatusChange: (id: string, status: JobStatus) => void;
  onDelete: (id: string) => void;
  onExportSingleIcs: (job: JobApplication) => void;
}

export default function JobTableView({
  jobs,
  onEdit,
  onStatusChange,
  onDelete,
  onExportSingleIcs,
}: JobTableViewProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
      <div
        tabIndex={0}
        role="region"
        aria-label="Job applications table"
        className="table-scroll-region overflow-x-auto"
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#09090B]/70 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <th className="px-4 py-2.5">Company &amp; Role</th>
              <th className="px-3 py-2.5">Location</th>
              <th className="px-3 py-2.5">Salary</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Applied</th>
              <th className="px-3 py-2.5">Follow-up</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
            {jobs.map((job) => {
              const safeUrl = sanitizeExternalUrl(job.jobUrl);
              const canExportIcs = Boolean(job.followUpDate.trim() || job.appliedDate.trim());
              return (
                <tr
                  key={job.id}
                  className="group transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                >
                  <td className="max-w-[280px] px-4 py-3 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(job)}
                        className="min-w-0 text-left"
                      >
                        <div className="font-semibold text-zinc-950 dark:text-white group-hover:underline">
                          {job.company || 'Untitled Company'}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300">
                          {job.roleTitle || 'Untitled Role'}
                        </div>
                      </button>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open job posting for ${job.company} ${job.roleTitle}`}
                          title={safeUrl}
                          className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    {job.notes.trim() && (
                      <p className="mt-1 line-clamp-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {job.notes}
                      </p>
                    )}
                  </td>

                  <td className="px-3 py-3 align-top text-zinc-600 dark:text-zinc-300">
                    {job.location || '—'}
                  </td>

                  <td className="px-3 py-3 align-top font-mono text-[11px] tabular-readout text-zinc-700 dark:text-zinc-300">
                    {job.salaryRange || '—'}
                  </td>

                  <td className="px-3 py-3 align-top">
                    <select
                      aria-label={`Status for ${job.company} ${job.roleTitle}`}
                      value={job.status}
                      onChange={(e) => onStatusChange(job.id, e.target.value as JobStatus)}
                      className={`h-7 rounded-md border px-2 text-[11px] font-medium outline-none transition-colors ${
                        job.status === 'Offer'
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : job.status === 'Rejected'
                            ? 'border-zinc-200/80 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500'
                            : 'border-zinc-200/80 bg-white text-zinc-900 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100'
                      }`}
                    >
                      {JOB_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="px-3 py-3 align-top font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
                    {job.appliedDate || '—'}
                  </td>

                  <td className="px-3 py-3 align-top">
                    <FollowUpBadge followUpDate={job.followUpDate} status={job.status} />
                  </td>

                  <td className="px-4 py-3 align-top text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onExportSingleIcs(job)}
                        disabled={!canExportIcs}
                        title={
                          canExportIcs
                            ? 'Download .ics follow-up calendar event'
                            : 'Set a follow-up or applied date to export .ics'
                        }
                        aria-label={`Export calendar event for ${job.company}`}
                        className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[10px] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        <span>.ics</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEdit(job)}
                        aria-label={`Edit ${job.company} ${job.roleTitle}`}
                        title="Edit application"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(job.id)}
                        aria-label={`Delete ${job.company} ${job.roleTitle}`}
                        title="Delete application"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
