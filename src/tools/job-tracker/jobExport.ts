import { downloadIcs, type IcsEvent } from '../../lib/ics';
import {
  computeFollowUpStatus,
  sanitizeExternalUrl,
  type JobApplication,
} from './types';

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeFilenameSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'job-application';
}

export function generateJobsCsvBlob(jobs: readonly JobApplication[]): Blob {
  const lines: string[] = [];
  lines.push(
    [
      'Company',
      'Role Title',
      'Location / Remote',
      'Salary Range',
      'Status',
      'Applied Date',
      'Follow-up Date',
      'Follow-up Status',
      'Job URL',
      'Notes',
      'Updated At',
    ]
      .map(csvEscape)
      .join(',')
  );

  for (const job of jobs) {
    const badge = computeFollowUpStatus(job.followUpDate, job.status);
    lines.push(
      [
        job.company,
        job.roleTitle,
        job.location,
        job.salaryRange,
        job.status,
        job.appliedDate,
        job.followUpDate,
        badge.label || (job.followUpDate ? 'Closed' : ''),
        job.jobUrl,
        job.notes,
        job.updatedAt,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  const csvContent = lines.join('\r\n');
  const bytes = new TextEncoder().encode(csvContent);
  return new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
}

export function downloadJobsCsv(
  jobs: readonly JobApplication[],
  filename = 'localkit-job-applications.csv'
): void {
  const blob = generateJobsCsvBlob(jobs);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildJobIcsEvent(job: JobApplication): IcsEvent | null {
  const eventDate = job.followUpDate.trim() || job.appliedDate.trim();
  if (!eventDate) {
    return null;
  }

  const actionVerb =
    job.status === 'Interview'
      ? 'Interview / Follow-up'
      : job.status === 'Offer'
        ? 'Offer Deadline / Follow-up'
        : 'Follow-up';

  const summary = `${actionVerb}: ${job.company || 'Company'} — ${job.roleTitle || 'Role'}`;
  const safeUrl = sanitizeExternalUrl(job.jobUrl);
  const descLines = [
    `Company: ${job.company || '—'}`,
    `Role: ${job.roleTitle || '—'}`,
    `Status: ${job.status}`,
  ];
  if (job.salaryRange.trim()) {
    descLines.push(`Salary Range: ${job.salaryRange.trim()}`);
  }
  if (job.appliedDate.trim()) {
    descLines.push(`Applied Date: ${job.appliedDate.trim()}`);
  }
  if (job.followUpDate.trim()) {
    descLines.push(`Follow-up Date: ${job.followUpDate.trim()}`);
  }
  if (safeUrl) {
    descLines.push(`Job URL: ${safeUrl}`);
  }
  if (job.notes.trim()) {
    descLines.push(`Notes: ${job.notes.trim()}`);
  }

  return {
    uid: `localkit-job-${job.id}@localkit.local`,
    summary,
    description: descLines.join('\n'),
    location: job.location.trim() || undefined,
    start: eventDate,
    allDay: true,
    alarm: {
      minutesBefore: 60,
      description: summary,
    },
  };
}

export function exportSingleJobIcs(job: JobApplication): boolean {
  const event = buildJobIcsEvent(job);
  if (!event) {
    return false;
  }
  const slug = sanitizeFilenameSlug(`${job.company}-${job.roleTitle}`);
  downloadIcs(`${slug}-follow-up.ics`, event, 'LocalKit Job Tracker');
  return true;
}

export function exportBulkJobsIcs(jobs: readonly JobApplication[]): number {
  const events: IcsEvent[] = [];
  for (const job of jobs) {
    if (job.status === 'Rejected') continue;
    const event = buildJobIcsEvent(job);
    if (event) {
      events.push(event);
    }
  }
  if (events.length === 0) {
    return 0;
  }
  downloadIcs('localkit-job-followups.ics', events, 'LocalKit Job Tracker');
  return events.length;
}
