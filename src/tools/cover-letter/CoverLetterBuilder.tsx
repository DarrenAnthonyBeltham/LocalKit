import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { consumeHandoffPayloads } from '../../lib/transfer';
import { analyzeJobMatch, appendSkillToResume } from '../ats-resume/keywords';
import { normalizeResumeData, type ResumeData } from '../ats-resume/types';
import CoverLetterPaperStage from './CoverLetterPaperStage';
import {
  buildCandidateResumeData,
  extractAchievementsFromResume,
  generateStructuredDraft,
  getLetterKeywordHits,
} from './generator';
import {
  DEFAULT_COVER_LETTER,
  DEFAULT_COVER_LETTER_LAYOUT,
  formatCoverLetterDate,
  normalizeCoverLetterData,
  normalizeCoverLetterLayout,
  splitContactLine,
  TONE_OPTIONS,
  type CoverLetterData,
  type CoverLetterLayoutSettings,
  type CoverLetterTone,
} from './types';

const SAMPLE_JOB_DESCRIPTION =
  'We are hiring a Senior Frontend Engineer at Acme Studio to architect TypeScript, React, and Astro applications. You will optimize Core Web Vitals, manage local state with IndexedDB, deploy edge services on Cloudflare Workers, and build design systems with Tailwind CSS and Playwright.';

function getScoreTone(score: number): {
  barClass: string;
  textClass: string;
  badgeClass: string;
  label: string;
} {
  if (score >= 75) {
    return {
      barClass: 'bg-emerald-600 dark:bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
      label: 'Strong Match',
    };
  }
  if (score >= 45) {
    return {
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
      badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
      label: 'Moderate Match',
    };
  }
  return {
    barClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-400',
    badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    label: 'Needs Keywords',
  };
}

function isSavedLetterBundle(
  value: unknown
): value is { letter?: unknown; layout?: unknown; jobDesc?: unknown } {
  return typeof value === 'object' && value !== null && 'letter' in value;
}

export default function CoverLetterBuilder() {
  const [isPro, setIsPro] = useState(false);
  const [letter, setLetter] = useState<CoverLetterData>(DEFAULT_COVER_LETTER);
  const [layout, setLayout] = useState<CoverLetterLayoutSettings>(DEFAULT_COVER_LETTER_LAYOUT);
  const [jobDesc, setJobDesc] = useState('');
  const [loadedResume, setLoadedResume] = useState<ResumeData | null>(null);
  const [savedResumes, setSavedResumes] = useState<SavedRecord[]>([]);
  const [savedLetters, setSavedLetters] = useState<SavedRecord[]>([]);
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    const handler = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handler);

    listRecords('resumes')
      .then(setSavedResumes)
      .catch(() => {});

    listRecords('cover-letters')
      .then(setSavedLetters)
      .catch(() => {
        setErrorMessage('Unable to read saved cover letters from local browser storage.');
      });

    consumeHandoffPayloads('resume-to-cover-letter')
      .then((handoffs) => {
        const latest = handoffs[handoffs.length - 1];
        if (!latest) return;
        const p = latest.payload;
        setLetter((prev) => {
          const nextProfile: CoverLetterData = {
            ...prev,
            fullName: p.fullName?.trim() || prev.fullName,
            email: p.email?.trim() ?? '',
            phone: p.phone?.trim() ?? '',
            summary: p.summary?.trim() ?? prev.summary,
            skills: p.skills && p.skills.length > 0 ? p.skills.join(', ') : prev.skills,
            targetRole: p.targetRole?.trim() || prev.targetRole,
            date: formatCoverLetterDate(),
          };
          const draft = generateStructuredDraft(nextProfile, null, nextProfile.tone);
          return {
            ...nextProfile,
            ...draft,
          };
        });
        setHasManualEdits(false);
        setStatusMessage(`Imported resume profile for "${p.fullName || 'Applicant'}" from ATS Resume Workbench.`);
      })
      .catch(() => {});

    return () => window.removeEventListener('pro-status-changed', handler);
  }, []);

  const candidateResume = useMemo(
    () => buildCandidateResumeData(letter, loadedResume),
    [letter, loadedResume]
  );

  const keywordReport = useMemo(
    () => analyzeJobMatch(candidateResume, jobDesc),
    [candidateResume, jobDesc]
  );

  const letterKeywordHits = useMemo(
    () => getLetterKeywordHits(letter, keywordReport),
    [letter, keywordReport]
  );

  const scoreTone = keywordReport ? getScoreTone(keywordReport.score) : null;

  function showStatus(message: string) {
    setErrorMessage(null);
    setStatusMessage(message);
  }

  function updateLayout(patch: Partial<CoverLetterLayoutSettings>) {
    setLayout((prev) => ({ ...prev, ...patch }));
  }

  function applyDraftToLetter(nextLetter: CoverLetterData, toneOverride?: CoverLetterTone): CoverLetterData {
    const candidate = buildCandidateResumeData(nextLetter, loadedResume);
    const analysis = analyzeJobMatch(candidate, jobDesc);
    const draft = generateStructuredDraft(nextLetter, analysis, toneOverride ?? nextLetter.tone);
    return {
      ...nextLetter,
      tone: toneOverride ?? nextLetter.tone,
      ...draft,
    };
  }

  function handleFieldChange<K extends keyof CoverLetterData>(field: K, value: CoverLetterData[K]) {
    setLetter((prev) => {
      const updated = { ...prev, [field]: value };
      if (!hasManualEdits && field !== 'opening' && field !== 'body' && field !== 'closing' && field !== 'signOff') {
        return applyDraftToLetter(updated);
      }
      return updated;
    });
  }

  function handleParagraphChange(field: 'opening' | 'body' | 'closing' | 'signOff', value: string) {
    setHasManualEdits(true);
    setLetter((prev) => ({ ...prev, [field]: value }));
  }

  function handleJobDescChange(nextJd: string) {
    setJobDesc(nextJd);
    if (!hasManualEdits) {
      const candidate = buildCandidateResumeData(letter, loadedResume);
      const analysis = analyzeJobMatch(candidate, nextJd);
      const draft = generateStructuredDraft(letter, analysis, letter.tone);
      setLetter((prev) => ({ ...prev, ...draft }));
    }
  }

  function handleToneChange(nextTone: CoverLetterTone) {
    setLetter((prev) => {
      if (!hasManualEdits) {
        return applyDraftToLetter({ ...prev, tone: nextTone }, nextTone);
      }
      return { ...prev, tone: nextTone };
    });
  }

  function handleRegenerateDraft() {
    setLetter((prev) => applyDraftToLetter(prev, prev.tone));
    setHasManualEdits(false);
    showStatus(`Drafted 3-paragraph cover letter in ${letter.tone} tone.`);
  }

  function handleLoadSavedResume(record: SavedRecord) {
    try {
      const normalized = normalizeResumeData(record.payload);
      const contactParts = splitContactLine(normalized.contact);
      const achievements = extractAchievementsFromResume(normalized);
      const primaryRole = normalized.experience.find((e) => e.role.trim())?.role.trim() || '';

      setLoadedResume(normalized);
      setLetter((prev) => {
        const nextProfile: CoverLetterData = {
          ...prev,
          fullName: normalized.fullName || prev.fullName,
          email: contactParts.email || prev.email,
          phone: contactParts.phone || prev.phone,
          location: contactParts.location || prev.location,
          portfolioUrl: contactParts.portfolioUrl || prev.portfolioUrl,
          targetRole: primaryRole || prev.targetRole,
          summary: normalized.summary || prev.summary,
          skills: normalized.skills || prev.skills,
          achievements: achievements.length > 0 ? achievements : prev.achievements,
        };
        if (!hasManualEdits) {
          const analysis = analyzeJobMatch(
            buildCandidateResumeData(nextProfile, normalized),
            jobDesc
          );
          const draft = generateStructuredDraft(nextProfile, analysis, nextProfile.tone);
          return { ...nextProfile, ...draft };
        }
        return nextProfile;
      });
      showStatus(`Loaded applicant profile & achievements from "${record.name}".`);
    } catch {
      setErrorMessage('Could not parse the selected resume record from IndexedDB.');
    }
  }

  function handleAddMissingKeyword(label: string) {
    setLetter((prev) => {
      const nextSkills = appendSkillToResume(prev.skills, label);
      const updated = { ...prev, skills: nextSkills };
      if (!hasManualEdits) {
        return applyDraftToLetter(updated);
      }
      return updated;
    });
    showStatus(`Added "${label}" to Skills.`);
  }

  function handleWeaveIntoBody(text: string, isAchievement = false) {
    setHasManualEdits(true);
    setLetter((prev) => {
      const cleanInsert = text.trim();
      if (!cleanInsert) return prev;
      if (prev.body.toLowerCase().includes(cleanInsert.toLowerCase())) {
        return prev;
      }
      const trimmedBody = prev.body.trim();
      const addition = isAchievement
        ? cleanInsert.endsWith('.')
          ? cleanInsert
          : `${cleanInsert}.`
        : `Additionally, I bring hands-on experience with ${cleanInsert}.`;
      const separator = trimmedBody.length > 0 ? ' ' : '';
      return {
        ...prev,
        body: `${trimmedBody}${separator}${addition}`,
      };
    });
    showStatus(isAchievement ? 'Inserted achievement into Body paragraph.' : `Wove "${text}" into Body paragraph.`);
  }

  async function handleSaveCoverLetter() {
    setErrorMessage(null);
    try {
      const companyPart = letter.companyName.trim() ? ` — ${letter.companyName.trim()}` : '';
      const rolePart = letter.targetRole.trim() ? ` (${letter.targetRole.trim()})` : '';
      const label = `${letter.fullName.trim() || 'Untitled'}${companyPart}${rolePart}`;
      await saveRecord({
        id: crypto.randomUUID(),
        category: 'cover-letters',
        name: label,
        updatedAt: new Date().toISOString(),
        payload: {
          letter,
          layout,
          jobDesc,
        },
      });
      setSavedLetters(await listRecords('cover-letters'));
      showStatus(`Saved "${label}" to IndexedDB.`);
    } catch {
      setErrorMessage('Could not save cover letter draft to IndexedDB.');
    }
  }

  function handleLoadSavedLetter(record: SavedRecord) {
    try {
      if (isSavedLetterBundle(record.payload)) {
        const nextLetter = normalizeCoverLetterData(record.payload.letter);
        const nextLayout = normalizeCoverLetterLayout(record.payload.layout);
        const nextJd = typeof record.payload.jobDesc === 'string' ? record.payload.jobDesc : '';
        setLetter(nextLetter);
        setLayout(nextLayout);
        setJobDesc(nextJd);
      } else {
        setLetter(normalizeCoverLetterData(record.payload));
      }
      setHasManualEdits(true);
      showStatus(`Loaded "${record.name}".`);
    } catch {
      setErrorMessage('Could not load saved cover letter from IndexedDB.');
    }
  }

  async function handleDeleteSavedLetter(id: string) {
    setErrorMessage(null);
    try {
      await deleteRecord(id);
      setSavedLetters(await listRecords('cover-letters'));
    } catch {
      setErrorMessage('Could not delete saved cover letter.');
    }
  }

  async function handleExportDocx() {
    if (!getProStatus().isPro) {
      openProModal();
      return;
    }
    setErrorMessage(null);
    setIsExportingDocx(true);
    try {
      const { exportCoverLetterDocx } = await import('./exportDocx');
      await exportCoverLetterDocx(letter, layout);
      showStatus('Exported cover letter .docx locally.');
    } catch {
      setErrorMessage('Failed to generate .docx file. Please verify your cover letter fields and try again.');
    } finally {
      setIsExportingDocx(false);
    }
  }

  function handleReset() {
    setLoadedResume(null);
    setLetter({ ...DEFAULT_COVER_LETTER, date: formatCoverLetterDate() });
    setLayout(DEFAULT_COVER_LETTER_LAYOUT);
    setJobDesc('');
    setHasManualEdits(false);
    showStatus('Reset cover letter workbench to sample profile.');
  }

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start print:block">
      <aside className="no-print w-full min-w-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:w-[440px] lg:shrink-0 xl:w-[468px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
              Cover Letter Inspector
            </h2>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
              {letter.tone}
            </span>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="space-y-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/70 px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportDocx}
              disabled={isExportingDocx}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              {isExportingDocx ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : isPro ? (
                <FileText className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {isExportingDocx ? 'Generating...' : isPro ? 'Export .docx' : '.docx (Pro)'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleSaveCoverLetter}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Save className="h-3 w-3 shrink-0" />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={handleRegenerateDraft}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <RefreshCw className="h-3 w-3 shrink-0" />
              <span>Auto-Draft 3 Paragraphs</span>
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 border-b border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-rose-500/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div className="flex items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss notice"
              className="rounded p-0.5 hover:bg-emerald-500/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <InspectorSection
          title="Applicant & Resume Source"
          badge={savedResumes.length > 0 ? `${savedResumes.length} saved` : undefined}
          defaultOpen={true}
        >
          <div className="space-y-3">
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  <FolderOpen className="h-3 w-3" />
                  <span>Load Saved Resume (IndexedDB)</span>
                </span>
                <a
                  href="/tools/ats-resume"
                  className="font-mono text-[10px] text-zinc-500 underline-offset-2 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-white"
                >
                  Open ATS Resume
                </a>
              </div>

              {savedResumes.length === 0 ? (
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  No saved resumes in IndexedDB yet. Save a version in ATS Resume Workbench or edit fields below.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {savedResumes.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => handleLoadSavedResume(rec)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 py-1 text-[11px] font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
                    >
                      <FolderOpen className="h-3 w-3 shrink-0 text-zinc-500" />
                      <span className="truncate">{rec.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cl-full-name"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Full Name
                </label>
                <input
                  id="cl-full-name"
                  value={letter.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder="Alex Morgan"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-target-role"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Target Role
                </label>
                <input
                  id="cl-target-role"
                  value={letter.targetRole}
                  onChange={(e) => handleFieldChange('targetRole', e.target.value)}
                  placeholder="Senior Frontend Engineer"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-email"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Email
                </label>
                <input
                  id="cl-email"
                  type="email"
                  value={letter.email}
                  onChange={(e) => handleFieldChange('email', e.target.value)}
                  placeholder="alex@example.com"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-phone"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Phone
                </label>
                <input
                  id="cl-phone"
                  value={letter.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="+1 (555) 234-5678"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-location"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Location
                </label>
                <input
                  id="cl-location"
                  value={letter.location}
                  onChange={(e) => handleFieldChange('location', e.target.value)}
                  placeholder="Jakarta, ID"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-portfolio"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Portfolio / LinkedIn
                </label>
                <input
                  id="cl-portfolio"
                  value={letter.portfolioUrl}
                  onChange={(e) => handleFieldChange('portfolioUrl', e.target.value)}
                  placeholder="linkedin.com/in/alexmorgan"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cl-skills"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Core Skills
              </label>
              <input
                id="cl-skills"
                value={letter.skills}
                onChange={(e) => handleFieldChange('skills', e.target.value)}
                placeholder="TypeScript, React, Astro, Tailwind CSS"
                className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cl-summary"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Resume Summary
              </label>
              <textarea
                id="cl-summary"
                rows={2}
                value={letter.summary}
                onChange={(e) => handleFieldChange('summary', e.target.value)}
                placeholder="Brief summary of experience and domain strengths..."
                className="mt-0.5 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Target Job & JD Keyword Match"
          badge={keywordReport ? `${keywordReport.score}%` : undefined}
          defaultOpen={true}
          action={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleJobDescChange(SAMPLE_JOB_DESCRIPTION)}
                className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                Sample JD
              </button>
              {jobDesc.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => handleJobDescChange('')}
                  className="text-[10px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  Clear
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="cl-company"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Company
                </label>
                <input
                  id="cl-company"
                  value={letter.companyName}
                  onChange={(e) => handleFieldChange('companyName', e.target.value)}
                  placeholder="Acme Studio"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-hiring-manager"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Recipient
                </label>
                <input
                  id="cl-hiring-manager"
                  value={letter.hiringManager}
                  onChange={(e) => handleFieldChange('hiringManager', e.target.value)}
                  placeholder="Hiring Manager"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cl-date"
                  className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Date
                </label>
                <input
                  id="cl-date"
                  value={letter.date}
                  onChange={(e) => handleFieldChange('date', e.target.value)}
                  placeholder="December 15, 2026"
                  className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cl-job-desc" className="sr-only">
                Paste Job Description
              </label>
              <textarea
                id="cl-job-desc"
                rows={3}
                value={jobDesc}
                onChange={(e) => handleJobDescChange(e.target.value)}
                placeholder="Paste a Job Description to highlight matched keywords, prefill your 3-paragraph cover letter, and weave achievements..."
                className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            {keywordReport && scoreTone && (
              <div className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className={`font-mono text-xl font-bold tabular-nums ${scoreTone.textClass}`}>
                        {keywordReport.score}%
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {keywordReport.matched.length}/{keywordReport.total} matched
                      </span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${scoreTone.badgeClass}`}
                    >
                      {scoreTone.label}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-valuenow={keywordReport.score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Job description keyword match score"
                    className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${scoreTone.barClass}`}
                      style={{ width: `${keywordReport.score}%` }}
                    />
                  </div>
                </div>

                {keywordReport.matched.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Matched Keywords (Click to insert in Body)
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {keywordReport.matched.map((item) => {
                        const inLetter = letterKeywordHits.has(item.key);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleWeaveIntoBody(item.label, false)}
                            title={
                              inLetter
                                ? `"${item.label}" is already in your letter`
                                : `Insert "${item.label}" into Body paragraph`
                            }
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                              inLetter
                                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-800 hover:border-zinc-500 dark:text-zinc-200'
                            }`}
                          >
                            <Check className="h-2.5 w-2.5" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {keywordReport.missing.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Missing from Profile — Click to add to Skills
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {keywordReport.missing.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleAddMissingKeyword(item.label)}
                          title={`Add "${item.label}" to Skills`}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {letter.achievements.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Resume Achievements (Click to insert in Body)
                </p>
                <div className="space-y-1">
                  {letter.achievements.slice(0, 4).map((achievement, idx) => (
                    <button
                      key={`ach-${idx}`}
                      type="button"
                      onClick={() => handleWeaveIntoBody(achievement, true)}
                      className="flex w-full items-start gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 py-1.5 text-left text-[11px] text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                    >
                      <Plus className="mt-0.5 h-3 w-3 shrink-0 text-zinc-500" />
                      <span className="line-clamp-2">{achievement}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </InspectorSection>

        <InspectorSection
          title="3-Paragraph Letter & Tone"
          badge={letter.tone}
          defaultOpen={true}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                options={TONE_OPTIONS}
                value={letter.tone}
                onChange={handleToneChange}
                ariaLabel="Cover letter tone"
              />

              {hasManualEdits && (
                <button
                  type="button"
                  onClick={handleRegenerateDraft}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Apply {letter.tone} Draft</span>
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="cl-opening"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                1. Opening Paragraph (Hook &amp; Role Alignment)
              </label>
              <textarea
                id="cl-opening"
                rows={4}
                value={letter.opening}
                onChange={(e) => handleParagraphChange('opening', e.target.value)}
                placeholder="State the target role, company, and concise value proposition..."
                className="mt-0.5 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cl-body"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                2. Body Paragraph (Evidence, Keywords &amp; Impact)
              </label>
              <textarea
                id="cl-body"
                rows={5}
                value={letter.body}
                onChange={(e) => handleParagraphChange('body', e.target.value)}
                placeholder="Highlight quantified achievements and matched job description skills..."
                className="mt-0.5 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cl-closing"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                3. Closing Paragraph (Call to Action)
              </label>
              <textarea
                id="cl-closing"
                rows={3}
                value={letter.closing}
                onChange={(e) => handleParagraphChange('closing', e.target.value)}
                placeholder="Express enthusiasm and invite the next conversation..."
                className="mt-0.5 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cl-signoff"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Sign-off
              </label>
              <input
                id="cl-signoff"
                value={letter.signOff}
                onChange={(e) => handleParagraphChange('signOff', e.target.value)}
                placeholder="Sincerely,"
                className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Saved Cover Letters"
          badge={`${savedLetters.length}`}
          defaultOpen={savedLetters.length > 0}
        >
          {savedLetters.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No saved cover letters in IndexedDB yet. Use &ldquo;Save Draft&rdquo; above to store a version locally.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {savedLetters.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadSavedLetter(item)}
                    className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {item.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSavedLetter(item.id)}
                    aria-label={`Delete saved cover letter ${item.name}`}
                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </InspectorSection>
      </aside>

      <CoverLetterPaperStage
        letter={letter}
        layout={layout}
        onLayoutChange={updateLayout}
      />
    </div>
  );
}
