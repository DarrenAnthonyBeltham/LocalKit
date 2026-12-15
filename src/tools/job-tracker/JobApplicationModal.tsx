import { useEffect, useState, type SyntheticEvent } from 'react';
import { CalendarPlus, Trash2, X } from 'lucide-react';
import {
  JOB_STATUSES,
  addDaysIso,
  getTodayIso,
  sanitizeExternalUrl,
  type JobApplication,
  type JobStatus,
} from './types';

interface JobApplicationModalProps {
  initialJob: JobApplication;
  isNew: boolean;
  onSave: (job: JobApplication) => void;
  onDelete?: (id: string) => void;
  onExportIcs: (job: JobApplication) => void;
  onClose: () => void;
}

export default function JobApplicationModal({
  initialJob,
  isNew,
  onSave,
  onDelete,
  onExportIcs,
  onClose,
}: JobApplicationModalProps) {
  const [draft, setDraft] = useState<JobApplication>(initialJob);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setDraft(initialJob);
    setValidationError('');
  }, [initialJob]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const inputClass =
    'w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500 dark:focus:border-zinc-500';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1';

  const trimmedUrl = draft.jobUrl.trim();
  const hasInvalidUrl = trimmedUrl.length > 0 && sanitizeExternalUrl(trimmedUrl) === '';

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.company.trim()) {
      setValidationError('Company name is required.');
      return;
    }
    if (!draft.roleTitle.trim()) {
      setValidationError('Role title is required.');
      return;
    }
    if (hasInvalidUrl) {
      setValidationError('Job URL must start with http:// or https://.');
      return;
    }

    onSave({
      ...draft,
      company: draft.company.trim(),
      roleTitle: draft.roleTitle.trim(),
      location: draft.location.trim(),
      salaryRange: draft.salaryRange.trim(),
      jobUrl: trimmedUrl,
      notes: draft.notes.trim(),
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-3 sm:p-5 backdrop-blur-xs dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111113]/95 px-5 py-3.5 backdrop-blur-xs">
          <div>
            <h2
              id="job-modal-title"
              className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white"
            >
              {isNew ? 'Add Job Application' : 'Edit Application'}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              Saved locally in IndexedDB • 0B transmitted
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application editor"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError && (
            <div className="rounded-lg border border-zinc-950/30 dark:border-white/30 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-950 dark:text-zinc-100">
              {validationError}
            </div>
          )}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="job-company" className={labelClass}>
                Company *
              </label>
              <input
                id="job-company"
                type="text"
                required
                placeholder="e.g. Linear"
                value={draft.company}
                onChange={(e) => setDraft((prev) => ({ ...prev, company: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="job-role" className={labelClass}>
                Role Title *
              </label>
              <input
                id="job-role"
                type="text"
                required
                placeholder="e.g. Senior Product Engineer"
                value={draft.roleTitle}
                onChange={(e) => setDraft((prev) => ({ ...prev, roleTitle: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="job-location" className={labelClass}>
                Location / Remote
              </label>
              <input
                id="job-location"
                type="text"
                placeholder="e.g. Remote (US) or NYC Hybrid"
                value={draft.location}
                onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="job-salary" className={labelClass}>
                Salary Range
              </label>
              <input
                id="job-salary"
                type="text"
                placeholder="e.g. $175k – $210k"
                value={draft.salaryRange}
                onChange={(e) => setDraft((prev) => ({ ...prev, salaryRange: e.target.value }))}
                className={`${inputClass} font-mono tabular-readout`}
              />
            </div>

            <div>
              <label htmlFor="job-status" className={labelClass}>
                Pipeline Status
              </label>
              <select
                id="job-status"
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, status: e.target.value as JobStatus }))
                }
                className={inputClass}
              >
                {JOB_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-url" className={labelClass}>
                Job URL
              </label>
              <input
                id="job-url"
                type="url"
                placeholder="https://company.com/careers/role"
                value={draft.jobUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, jobUrl: e.target.value }))}
                className={inputClass}
              />
              {hasInvalidUrl && (
                <p className="mt-1 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                  Enter a full URL beginning with https:// or http://
                </p>
              )}
            </div>

            <div>
              <label htmlFor="job-applied-date" className={labelClass}>
                Applied Date
              </label>
              <input
                id="job-applied-date"
                type="date"
                value={draft.appliedDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, appliedDate: e.target.value }))}
                className={`${inputClass} font-mono tabular-readout`}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="job-followup-date" className={`${labelClass} mb-0`}>
                  Follow-up Date
                </label>
                <div className="flex items-center gap-1">
                  {[
                    { label: 'Today', days: 0 },
                    { label: '+3d', days: 3 },
                    { label: '+7d', days: 7 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          followUpDate: addDaysIso(getTodayIso(), preset.days),
                        }))
                      }
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {draft.followUpDate && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, followUpDate: '' }))}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                id="job-followup-date"
                type="date"
                value={draft.followUpDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, followUpDate: e.target.value }))}
                className={`${inputClass} font-mono tabular-readout`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="job-notes" className={labelClass}>
              Notes &amp; Interview Prep
            </label>
            <textarea
              id="job-notes"
              rows={3}
              placeholder="Recruiter contact, interview topics, referral name, compensation details..."
              value={draft.notes}
              onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {!isNew && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(draft.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onExportIcs(draft)}
                disabled={!draft.followUpDate.trim() && !draft.appliedDate.trim()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Add to Calendar (.ics)</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {isNew ? 'Save Application' : 'Update Application'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
