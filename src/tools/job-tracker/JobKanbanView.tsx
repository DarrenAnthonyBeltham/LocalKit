import { useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import FollowUpBadge from './FollowUpBadge';
import {
  JOB_STATUSES,
  sanitizeExternalUrl,
  type JobApplication,
  type JobStatus,
} from './types';

interface JobKanbanViewProps {
  jobs: readonly JobApplication[];
  onEdit: (job: JobApplication) => void;
  onAddInStage: (status: JobStatus) => void;
  onStatusChange: (id: string, status: JobStatus) => void;
  onDelete: (id: string) => void;
  onExportSingleIcs: (job: JobApplication) => void;
}

export default function JobKanbanView({
  jobs,
  onEdit,
  onAddInStage,
  onStatusChange,
  onDelete,
  onExportSingleIcs,
}: JobKanbanViewProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<JobStatus | null>(null);

  return (
    <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3">
      <div className="flex gap-3 overflow-x-auto pb-2">
        {JOB_STATUSES.map((stage, stageIndex) => {
          const columnJobs = jobs.filter((job) => job.status === stage);
          const isOver = dropTarget === stage;

          return (
            <section
              key={stage}
              aria-label={`${stage} stage`}
              onDragOver={(event) => {
                event.preventDefault();
                if (dropTarget !== stage) {
                  setDropTarget(stage);
                }
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropTarget((prev) => (prev === stage ? null : prev));
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const droppedJobId = event.dataTransfer.getData('text/plain') || draggedId;
                setDropTarget(null);
                setDraggedId(null);
                if (droppedJobId) {
                  onStatusChange(droppedJobId, stage);
                }
              }}
              className={`flex min-h-[340px] w-[272px] shrink-0 flex-col rounded-xl border transition-colors ${
                isOver
                  ? 'border-zinc-950 bg-zinc-100/90 dark:border-white dark:bg-zinc-900/90'
                  : 'border-zinc-200/80 bg-white/90 dark:border-zinc-800/80 dark:bg-[#111113]/90'
              }`}
            >
              <header className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold tracking-tight text-zinc-950 dark:text-white">
                    {stage}
                  </span>
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-readout text-zinc-600 dark:text-zinc-400">
                    {columnJobs.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onAddInStage(stage)}
                  aria-label={`Add application to ${stage}`}
                  title={`Add to ${stage}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </header>

              <div className="flex-1 space-y-2.5 p-2.5">
                {columnJobs.length === 0 ? (
                  <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 px-3 text-center font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                    Drop card or click +
                  </div>
                ) : (
                  columnJobs.map((job) => {
                    const safeUrl = sanitizeExternalUrl(job.jobUrl);
                    const canExportIcs = Boolean(job.followUpDate.trim() || job.appliedDate.trim());
                    const prevStage = stageIndex > 0 ? JOB_STATUSES[stageIndex - 1] : null;
                    const nextStage =
                      stageIndex < JOB_STATUSES.length - 1 ? JOB_STATUSES[stageIndex + 1] : null;

                    return (
                      <article
                        key={job.id}
                        draggable
                        onDragStart={(event) => {
                          setDraggedId(job.id);
                          event.dataTransfer.setData('text/plain', job.id);
                          event.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropTarget(null);
                        }}
                        className={`rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] p-3 transition-opacity ${
                          draggedId === job.id ? 'opacity-50' : 'opacity-100'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEdit(job)}
                            className="min-w-0 text-left"
                          >
                            <div className="truncate text-xs font-semibold text-zinc-950 dark:text-white hover:underline">
                              {job.company || 'Untitled Company'}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                              {job.roleTitle || 'Untitled Role'}
                            </div>
                          </button>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open job posting for ${job.company}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-500 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        {(job.location || job.salaryRange) && (
                          <div className="mt-2 space-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {job.location && <div className="truncate">{job.location}</div>}
                            {job.salaryRange && (
                              <div className="font-mono tabular-readout text-zinc-700 dark:text-zinc-300">
                                {job.salaryRange}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="mt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">
                          <FollowUpBadge followUpDate={job.followUpDate} status={job.status} />
                        </div>

                        {job.notes.trim() && (
                          <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                            {job.notes}
                          </p>
                        )}

                        <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!prevStage}
                              onClick={() => prevStage && onStatusChange(job.id, prevStage)}
                              aria-label={
                                prevStage ? `Move ${job.company} to ${prevStage}` : 'First stage'
                              }
                              title={prevStage ? `Move to ${prevStage}` : 'First stage'}
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-35 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <ChevronLeft className="h-3 w-3" />
                            </button>

                            <select
                              aria-label={`Change stage for ${job.company}`}
                              value={job.status}
                              onChange={(e) =>
                                onStatusChange(job.id, e.target.value as JobStatus)
                              }
                              className="h-6 max-w-[92px] rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-1 text-[10px] font-medium text-zinc-700 dark:text-zinc-300 outline-none"
                            >
                              {JOB_STATUSES.map((statusOption) => (
                                <option key={statusOption} value={statusOption}>
                                  {statusOption}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={!nextStage}
                              onClick={() => nextStage && onStatusChange(job.id, nextStage)}
                              aria-label={
                                nextStage ? `Move ${job.company} to ${nextStage}` : 'Final stage'
                              }
                              title={nextStage ? `Move to ${nextStage}` : 'Final stage'}
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-35 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <ChevronRight className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onExportSingleIcs(job)}
                              disabled={!canExportIcs}
                              aria-label={`Export calendar event for ${job.company}`}
                              title="Download .ics reminder"
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-35 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <CalendarPlus className="h-3 w-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onEdit(job)}
                              aria-label={`Edit ${job.company}`}
                              title="Edit application"
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDelete(job.id)}
                              aria-label={`Delete ${job.company}`}
                              title="Delete application"
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-500 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
