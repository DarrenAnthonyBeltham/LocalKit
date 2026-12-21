import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CalendarClock,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { EmptyWorkbench, SegmentedControl } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord } from '../../lib/storage';
import { stageHandoffPayload } from '../../lib/transfer';
import JobApplicationModal from './JobApplicationModal';
import JobKanbanView from './JobKanbanView';
import JobTableView from './JobTableView';
import {
  downloadJobsCsv,
  exportBulkJobsIcs,
  exportSingleJobIcs,
} from './jobExport';
import {
  FREE_JOB_LIMIT,
  JOB_STATUSES,
  computeFollowUpStatus,
  createEmptyJobApplication,
  createSamplePipeline,
  normalizeJobApplication,
  type JobApplication,
  type JobStatus,
  type TrackerViewMode,
} from './types';

type StatusFilter = 'ALL' | JobStatus;

export default function JobTrackerWorkbench() {
  const [jobs, setJobs] = useState<JobApplication[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isPro, setIsPro] = useState(false);

  const [viewMode, setViewMode] = useState<TrackerViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [onlyDueFollowUps, setOnlyDueFollowUps] = useState(false);

  const [editingState, setEditingState] = useState<{
    job: JobApplication;
    isNew: boolean;
  } | null>(null);

  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const statusTimerRef = useRef<number | null>(null);

  function flashStatus(message: string) {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(message);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
      statusTimerRef.current = null;
    }, 4500);
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);

    let cancelled = false;
    listRecords('jobs')
      .then((records) => {
        if (cancelled) return;
        const normalized = records.map((rec) => normalizeJobApplication(rec.payload, rec.id));
        setJobs(normalized);
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load job applications from IndexedDB.');
          setHydrated(true);
        }
      });

    const handleProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handleProChange);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  async function persistJob(job: JobApplication) {
    await saveRecord({
      id: job.id,
      category: 'jobs',
      name: `${job.company || 'Company'} — ${job.roleTitle || 'Role'}`,
      updatedAt: job.updatedAt,
      payload: job,
    });
  }

  function openNewModal(defaultStatus: JobStatus = 'Applied') {
    setErrorMessage('');
    if (!isPro && jobs.length >= FREE_JOB_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_JOB_LIMIT} tracked applications. Unlock LocalKit Pro for unlimited pipeline tracking.`
      );
      openProModal();
      return;
    }
    setEditingState({
      job: createEmptyJobApplication(defaultStatus),
      isNew: true,
    });
  }

  async function handleSaveJob(job: JobApplication) {
    setErrorMessage('');
    const exists = jobs.some((item) => item.id === job.id);
    if (!exists && !isPro && jobs.length >= FREE_JOB_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_JOB_LIMIT} tracked applications. Unlock Pro to add more.`
      );
      openProModal();
      return;
    }

    try {
      await persistJob(job);
      setJobs((prev) => {
        const next = exists
          ? prev.map((item) => (item.id === job.id ? job : item))
          : [job, ...prev];
        return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      });
      setEditingState(null);
      flashStatus(
        exists
          ? `Updated ${job.company} — ${job.roleTitle}.`
          : `Saved ${job.company} — ${job.roleTitle} to IndexedDB.`
      );
    } catch {
      setErrorMessage('Failed to save application to IndexedDB.');
    }
  }

  async function handleStatusChange(id: string, nextStatus: JobStatus) {
    const target = jobs.find((item) => item.id === id);
    if (!target || target.status === nextStatus) return;

    const updated: JobApplication = {
      ...target,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };

    try {
      await persistJob(updated);
      setJobs((prev) => prev.map((item) => (item.id === id ? updated : item)));
      flashStatus(`Moved ${updated.company} to ${nextStatus}.`);
    } catch {
      setErrorMessage('Failed to update application status in IndexedDB.');
    }
  }

  async function handleDeleteJob(id: string) {
    setErrorMessage('');
    const target = jobs.find((item) => item.id === id);
    try {
      await deleteRecord(id);
      setJobs((prev) => prev.filter((item) => item.id !== id));
      if (editingState?.job.id === id) {
        setEditingState(null);
      }
      if (target) {
        flashStatus(`Removed ${target.company} — ${target.roleTitle}.`);
      }
    } catch {
      setErrorMessage('Failed to delete application from IndexedDB.');
    }
  }

  async function handleLoadSamplePipeline() {
    setErrorMessage('');
    const samples = createSamplePipeline();
    const existingIds = new Set(jobs.map((item) => item.id));
    const freshSamples = samples.filter((item) => !existingIds.has(item.id));

    if (freshSamples.length === 0) {
      flashStatus('Sample pipeline applications are already loaded.');
      return;
    }

    let toInsert = freshSamples;
    let capped = false;

    if (!isPro) {
      const remainingSlots = Math.max(0, FREE_JOB_LIMIT - jobs.length);
      if (remainingSlots === 0) {
        setErrorMessage(
          `Free tier limit (${FREE_JOB_LIMIT} applications) reached. Unlock Pro for unlimited pipeline items.`
        );
        openProModal();
        return;
      }
      if (freshSamples.length > remainingSlots) {
        toInsert = freshSamples.slice(0, remainingSlots);
        capped = true;
      }
    }

    try {
      for (const sample of toInsert) {
        await persistJob(sample);
      }
      setJobs((prev) =>
        [...toInsert, ...prev].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      if (capped) {
        flashStatus(
          `Loaded ${toInsert.length} sample applications (Free cap of ${FREE_JOB_LIMIT} reached).`
        );
      } else {
        flashStatus(`Loaded ${toInsert.length} sample applications across all 6 stages.`);
      }
    } catch {
      setErrorMessage('Failed to save sample pipeline to IndexedDB.');
    }
  }

  function handleExportSingleIcs(job: JobApplication) {
    setErrorMessage('');
    const exported = exportSingleJobIcs(job);
    if (!exported) {
      setErrorMessage('Set a Follow-up Date or Applied Date before exporting an .ics event.');
      return;
    }
    flashStatus(`Exported .ics calendar event for ${job.company}.`);
  }

  function handleExportCsv() {
    setErrorMessage('');
    if (!isPro) {
      setErrorMessage('CSV export requires LocalKit Pro.');
      openProModal();
      return;
    }
    if (filteredJobs.length === 0) {
      setErrorMessage('No matching applications to export.');
      return;
    }
    downloadJobsCsv(filteredJobs);
    flashStatus(`Exported ${filteredJobs.length} application(s) to CSV.`);
  }

  async function handleReviewOfferContract() {
    const offer = jobs.find((j) => j.status === 'Offer') ?? jobs[0];
    if (!offer) return;
    try {
      await stageHandoffPayload(
        'offer-to-contract',
        'contract-checklist',
        {
          company: offer.company,
          roleTitle: offer.roleTitle,
          salaryRange: offer.salaryRange,
          notes: offer.notes,
        },
        'job-tracker'
      );
      window.location.href = '/tools/contract-checklist';
    } catch {
      setErrorMessage('Could not stage offer context for Contract Checklist.');
    }
  }

  function handleExportBulkIcs() {
    setErrorMessage('');
    if (!isPro) {
      setErrorMessage(
        'Bulk .ics schedule export requires LocalKit Pro. Single-event .ics export is free per application.'
      );
      openProModal();
      return;
    }
    const count = exportBulkJobsIcs(filteredJobs);
    if (count === 0) {
      setErrorMessage(
        'No active applications with Follow-up or Applied dates found in the current view.'
      );
      return;
    }
    flashStatus(`Exported ${count} follow-up event(s) to localkit-job-followups.ics.`);
  }

  const metrics = useMemo(() => {
    const byStatus: Record<JobStatus, number> = {
      Wishlist: 0,
      Applied: 0,
      Screening: 0,
      Interview: 0,
      Offer: 0,
      Rejected: 0,
    };
    let dueCount = 0;
    let overdueCount = 0;

    for (const job of jobs) {
      byStatus[job.status] += 1;
      const badge = computeFollowUpStatus(job.followUpDate, job.status);
      if (badge.urgency === 'overdue') {
        overdueCount += 1;
        dueCount += 1;
      } else if (badge.urgency === 'due-soon') {
        dueCount += 1;
      }
    }

    const activePipeline = byStatus.Applied + byStatus.Screening + byStatus.Interview;
    const interviewsAndOffers = byStatus.Interview + byStatus.Offer;

    return {
      total: jobs.length,
      byStatus,
      activePipeline,
      interviewsAndOffers,
      dueCount,
      overdueCount,
    };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      if (statusFilter !== 'ALL' && job.status !== statusFilter) {
        return false;
      }
      if (onlyDueFollowUps) {
        const badge = computeFollowUpStatus(job.followUpDate, job.status);
        if (badge.urgency !== 'overdue' && badge.urgency !== 'due-soon') {
          return false;
        }
      }
      if (!query) return true;
      return (
        job.company.toLowerCase().includes(query) ||
        job.roleTitle.toLowerCase().includes(query) ||
        job.location.toLowerCase().includes(query) ||
        job.salaryRange.toLowerCase().includes(query) ||
        job.notes.toLowerCase().includes(query) ||
        job.jobUrl.toLowerCase().includes(query)
      );
    });
  }, [jobs, searchQuery, statusFilter, onlyDueFollowUps]);

  const atFreeLimit = !isPro && jobs.length >= FREE_JOB_LIMIT;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Tracked Roles
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {isPro ? 'PRO · UNLIMITED' : `${metrics.total} / ${FREE_JOB_LIMIT} FREE`}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
            {metrics.total}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Active Pipeline
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {metrics.activePipeline}
            </span>
            <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
              Applied + Screen + Int
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Interviews &amp; Offers
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {metrics.interviewsAndOffers}
            </span>
            <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
              {metrics.byStatus.Offer} {metrics.byStatus.Offer === 1 ? 'offer' : 'offers'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyDueFollowUps((prev) => !prev)}
          aria-pressed={onlyDueFollowUps}
          className={`rounded-xl border px-4 py-3 text-left transition-colors ${
            onlyDueFollowUps
              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
              : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-[#111113] dark:hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                onlyDueFollowUps
                  ? 'text-zinc-300 dark:text-zinc-600'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Follow-ups Due
            </span>
            {metrics.overdueCount > 0 && (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-readout ${
                  onlyDueFollowUps
                    ? 'border-zinc-700 bg-zinc-800 text-white dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-950'
                    : 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                }`}
              >
                {metrics.overdueCount} Overdue
              </span>
            )}
          </div>
          <div
            className={`mt-1.5 flex items-baseline justify-between gap-2 font-mono ${
              onlyDueFollowUps ? 'text-white dark:text-zinc-950' : 'text-zinc-950 dark:text-white'
            }`}
          >
            <span className="text-2xl font-semibold tabular-readout">{metrics.dueCount}</span>
            <span
              className={`text-[10px] ${
                onlyDueFollowUps
                  ? 'text-zinc-300 dark:text-zinc-600'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {onlyDueFollowUps ? 'Filter active' : 'Click to filter'}
            </span>
          </div>
        </button>
      </div>

      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                aria-label="Search applications"
                placeholder="Search company, role, location, notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA] dark:bg-[#09090B] pl-8 pr-7 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500 dark:focus:border-zinc-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <SegmentedControl
              ariaLabel="Pipeline view mode"
              value={viewMode}
              onChange={setViewMode}
              size="sm"
              options={[
                { value: 'table', label: 'Table' },
                { value: 'kanban', label: 'Kanban' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSamplePipeline}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Load Sample Pipeline</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {isPro ? (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3 w-3 text-zinc-500" />
              )}
              <span>Export CSV</span>
              {!isPro && (
                <span className="rounded border border-zinc-200/80 dark:border-zinc-700 px-1 font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400">
                  Pro
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleReviewOfferContract()}
              disabled={jobs.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <span>Review Offer Contract →</span>
            </button>

            <button
              type="button"
              onClick={handleExportBulkIcs}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {isPro ? (
                <Download className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3 w-3 text-zinc-500" />
              )}
              <span>Export All .ics</span>
              {!isPro && (
                <span className="rounded border border-zinc-200/80 dark:border-zinc-700 px-1 font-mono text-[9px] uppercase text-zinc-500 dark:text-zinc-400">
                  Pro
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openNewModal('Applied')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{atFreeLimit ? 'Limit Reached (Pro)' : 'Add Application'}</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              statusFilter === 'ALL'
                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            <span>All</span>
            <span className="font-mono text-[10px] tabular-readout opacity-80">{jobs.length}</span>
          </button>

          {JOB_STATUSES.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>{status}</span>
                <span className="font-mono text-[10px] tabular-readout opacity-80">
                  {metrics.byStatus[status]}
                </span>
              </button>
            );
          })}

          {onlyDueFollowUps && (
            <button
              type="button"
              onClick={() => setOnlyDueFollowUps(false)}
              className="ml-auto inline-flex h-6 items-center gap-1 rounded-md border border-zinc-300 dark:border-zinc-700 px-2 font-mono text-[10px] text-zinc-700 dark:text-zinc-300"
            >
              <CalendarClock className="h-3 w-3" />
              <span>Due Follow-ups Only</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-zinc-950/30 dark:border-white/30 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs text-zinc-950 dark:text-zinc-100"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="text-zinc-500 hover:text-zinc-950 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#111113] px-3.5 py-2 font-mono text-[11px] text-zinc-700 dark:text-zinc-300"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss status message"
            className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!hydrated ? (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8 text-center font-mono text-xs text-zinc-500 dark:text-zinc-400">
          Loading local IndexedDB pipeline...
        </div>
      ) : jobs.length === 0 ? (
        <EmptyWorkbench
          icon={<Briefcase className="h-5 w-5" />}
          title="No job applications tracked yet"
          description="Keep your job search private in local IndexedDB. Track company, role, salary range, pipeline stage, and follow-up reminders with zero cloud accounts."
          primaryActionLabel="Add Application"
          onPrimaryAction={() => openNewModal('Applied')}
          sampleActionLabel="Load Sample Pipeline"
          onLoadSample={handleLoadSamplePipeline}
          hint={`IndexedDB storage • Free up to ${FREE_JOB_LIMIT} applications • Single .ics calendar export included`}
        />
      ) : filteredJobs.length === 0 ? (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-6 py-12 text-center">
          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
            No applications match the active filters
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Clear your search query or status filter to view all {jobs.length} tracked applications.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('ALL');
              setOnlyDueFollowUps(false);
            }}
            className="mt-4 inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <JobTableView
          jobs={filteredJobs}
          onEdit={(job) => setEditingState({ job, isNew: false })}
          onStatusChange={handleStatusChange}
          onDelete={handleDeleteJob}
          onExportSingleIcs={handleExportSingleIcs}
        />
      ) : (
        <JobKanbanView
          jobs={filteredJobs}
          onEdit={(job) => setEditingState({ job, isNew: false })}
          onAddInStage={(stage) => openNewModal(stage)}
          onStatusChange={handleStatusChange}
          onDelete={handleDeleteJob}
          onExportSingleIcs={handleExportSingleIcs}
        />
      )}

      {editingState && (
        <JobApplicationModal
          initialJob={editingState.job}
          isNew={editingState.isNew}
          onSave={handleSaveJob}
          onDelete={handleDeleteJob}
          onExportIcs={handleExportSingleIcs}
          onClose={() => setEditingState(null)}
        />
      )}
    </div>
  );
}
