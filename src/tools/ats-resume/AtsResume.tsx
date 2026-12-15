import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DropOverlay, InspectorSection } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { stageHandoffPayload } from '../../lib/transfer';
import { lintBullet, lintResumeBullets, MAX_BULLET_CHARS } from './bulletLinter';
import { analyzeJobMatch, appendSkillToResume } from './keywords';
import ResumePaperStage, { type StageViewMode } from './ResumePaperStage';
import {
  createEmptyEducation,
  createEmptyExperience,
  createEmptyProject,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_RESUME,
  normalizeResumeData,
  parseImportedResumeJson,
  SECTION_LABELS,
  serializeResumeJson,
  type EducationEntry,
  type ExperienceEntry,
  type ProjectEntry,
  type ResumeData,
  type ResumeLayoutSettings,
  type ResumeSectionKey,
} from './types';

const SAMPLE_JOB_DESCRIPTION =
  'We are hiring a Senior Frontend Engineer to architect TypeScript, React, and Astro applications. You will optimize performance, manage state with IndexedDB, deploy edge services on Cloudflare Workers, and implement GraphQL APIs, Docker containers, Playwright testing, and CI/CD pipelines alongside Kubernetes and Tailwind CSS.';

function reorderList<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= items.length) return items;
  const next = [...items];
  const current = next[index];
  const swapped = next[targetIndex];
  if (current === undefined || swapped === undefined) return items;
  next[index] = swapped;
  next[targetIndex] = current;
  return next;
}

function buildSafeJsonFilename(fullName: string): string {
  const slug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'ats-resume'}-resume.json`;
}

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

function BulletLintFeedback({ text }: { text: string }) {
  const result = lintBullet(text);
  if (result.isEmpty) return null;

  const isOverLimit = result.charCount > MAX_BULLET_CHARS;

  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 pl-4">
      <div className="flex flex-wrap items-center gap-1">
        {result.issues.length === 0 ? (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="h-2.5 w-2.5" />
            <span>Strong</span>
          </span>
        ) : (
          result.issues.map((issue) => (
            <span
              key={issue.code}
              title={issue.detail}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                issue.code === 'too-long'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
              }`}
            >
              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
              <span>{issue.label}</span>
            </span>
          ))
        )}
      </div>

      <span
        className={`font-mono text-[10px] tabular-nums ${
          isOverLimit
            ? 'font-semibold text-rose-600 dark:text-rose-400'
            : 'text-zinc-400 dark:text-zinc-500'
        }`}
      >
        {result.charCount}/{MAX_BULLET_CHARS}
      </span>
    </div>
  );
}

export default function AtsResume() {
  const [isPro, setIsPro] = useState(false);
  const [resume, setResume] = useState<ResumeData>(DEFAULT_RESUME);
  const [layout, setLayout] = useState<ResumeLayoutSettings>(DEFAULT_LAYOUT_SETTINGS);
  const [viewMode, setViewMode] = useState<StageViewMode>('formatted');
  const [jobDesc, setJobDesc] = useState('');
  const [versions, setVersions] = useState<SavedRecord[]>([]);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isStagingCoverLetter, setIsStagingCoverLetter] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    listRecords('resumes')
      .then(setVersions)
      .catch(() => {
        setErrorMessage('Unable to read saved resumes from local browser storage.');
      });
    const handler = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handler);
    return () => window.removeEventListener('pro-status-changed', handler);
  }, []);

  const keywordReport = useMemo(() => analyzeJobMatch(resume, jobDesc), [resume, jobDesc]);
  const lintSummary = useMemo(() => lintResumeBullets(resume), [resume]);

  const visibleSectionCount = useMemo(
    () => resume.sectionOrder.filter((key) => resume.visibleSections[key]).length,
    [resume.sectionOrder, resume.visibleSections]
  );

  const skillCount = useMemo(
    () =>
      resume.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean).length,
    [resume.skills]
  );

  function showStatus(message: string) {
    setErrorMessage(null);
    setStatusMessage(message);
  }

  function updateLayout(patch: Partial<ResumeLayoutSettings>) {
    setLayout((prev) => ({ ...prev, ...patch }));
  }

  function moveSection(index: number, direction: -1 | 1) {
    setResume((prev) => ({
      ...prev,
      sectionOrder: reorderList(prev.sectionOrder, index, direction),
    }));
  }

  function toggleSectionVisibility(sectionKey: ResumeSectionKey) {
    setResume((prev) => ({
      ...prev,
      visibleSections: {
        ...prev.visibleSections,
        [sectionKey]: !prev.visibleSections[sectionKey],
      },
    }));
  }

  function updateExperience(index: number, patch: Partial<ExperienceEntry>) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addExperience() {
    setResume((prev) => ({
      ...prev,
      experience: [...prev.experience, createEmptyExperience()],
    }));
  }

  function removeExperience(index: number) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== index),
    }));
  }

  function moveExperience(index: number, direction: -1 | 1) {
    setResume((prev) => ({
      ...prev,
      experience: reorderList(prev.experience, index, direction),
    }));
  }

  function updateExperienceBullet(expIndex: number, bulletIndex: number, value: string) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) => {
        if (i !== expIndex) return item;
        const nextBullets = item.bullets.map((b, bi) => (bi === bulletIndex ? value : b));
        return { ...item, bullets: nextBullets };
      }),
    }));
  }

  function handleExperienceBulletPaste(
    event: ClipboardEvent<HTMLInputElement>,
    expIndex: number,
    bulletIndex: number
  ) {
    const pasted = event.clipboardData.getData('text');
    if (!pasted.includes('\n')) return;
    const lines = pasted
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*]\s+/, '').trim())
      .filter(Boolean);
    if (lines.length <= 1) return;
    event.preventDefault();
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) => {
        if (i !== expIndex) return item;
        const nextBullets = [...item.bullets];
        nextBullets.splice(bulletIndex, 1, ...lines);
        return { ...item, bullets: nextBullets };
      }),
    }));
  }

  function addExperienceBullet(expIndex: number) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) =>
        i === expIndex ? { ...item, bullets: [...item.bullets, ''] } : item
      ),
    }));
  }

  function removeExperienceBullet(expIndex: number, bulletIndex: number) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) => {
        if (i !== expIndex) return item;
        if (item.bullets.length <= 1) {
          return { ...item, bullets: [''] };
        }
        return { ...item, bullets: item.bullets.filter((_, bi) => bi !== bulletIndex) };
      }),
    }));
  }

  function updateProject(index: number, patch: Partial<ProjectEntry>) {
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addProject() {
    setResume((prev) => ({
      ...prev,
      projects: [...prev.projects, createEmptyProject()],
    }));
  }

  function removeProject(index: number) {
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== index),
    }));
  }

  function moveProject(index: number, direction: -1 | 1) {
    setResume((prev) => ({
      ...prev,
      projects: reorderList(prev.projects, index, direction),
    }));
  }

  function updateProjectBullet(projIndex: number, bulletIndex: number, value: string) {
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) => {
        if (i !== projIndex) return item;
        const nextBullets = item.bullets.map((b, bi) => (bi === bulletIndex ? value : b));
        return { ...item, bullets: nextBullets };
      }),
    }));
  }

  function handleProjectBulletPaste(
    event: ClipboardEvent<HTMLInputElement>,
    projIndex: number,
    bulletIndex: number
  ) {
    const pasted = event.clipboardData.getData('text');
    if (!pasted.includes('\n')) return;
    const lines = pasted
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*]\s+/, '').trim())
      .filter(Boolean);
    if (lines.length <= 1) return;
    event.preventDefault();
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) => {
        if (i !== projIndex) return item;
        const nextBullets = [...item.bullets];
        nextBullets.splice(bulletIndex, 1, ...lines);
        return { ...item, bullets: nextBullets };
      }),
    }));
  }

  function addProjectBullet(projIndex: number) {
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) =>
        i === projIndex ? { ...item, bullets: [...item.bullets, ''] } : item
      ),
    }));
  }

  function removeProjectBullet(projIndex: number, bulletIndex: number) {
    setResume((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) => {
        if (i !== projIndex) return item;
        if (item.bullets.length <= 1) {
          return { ...item, bullets: [''] };
        }
        return { ...item, bullets: item.bullets.filter((_, bi) => bi !== bulletIndex) };
      }),
    }));
  }

  function updateEducation(index: number, patch: Partial<EducationEntry>) {
    setResume((prev) => ({
      ...prev,
      education: prev.education.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addEducation() {
    setResume((prev) => ({
      ...prev,
      education: [...prev.education, createEmptyEducation()],
    }));
  }

  function removeEducation(index: number) {
    setResume((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== index),
    }));
  }

  function moveEducation(index: number, direction: -1 | 1) {
    setResume((prev) => ({
      ...prev,
      education: reorderList(prev.education, index, direction),
    }));
  }

  function handleAddMissingKeyword(label: string) {
    setResume((prev) => ({
      ...prev,
      skills: appendSkillToResume(prev.skills, label),
    }));
    showStatus(`Added "${label}" to Skills.`);
  }

  function handleExportJson() {
    setErrorMessage(null);
    try {
      const jsonText = serializeResumeJson(resume, layout);
      const bytes = new TextEncoder().encode(jsonText);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/json' });
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = buildSafeJsonFilename(resume.fullName);
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        window.setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
        }, 1000);
      }
      showStatus('Exported resume JSON backup locally.');
    } catch {
      setErrorMessage('Could not export resume JSON file.');
    }
  }

  async function importResumeFiles(files: File[]) {
    const jsonFile = files.find(
      (f) => f.type === 'application/json' || f.name.toLowerCase().endsWith('.json')
    );
    if (!jsonFile) {
      setErrorMessage('Unsupported file type. Please drop or select a .json resume file.');
      return;
    }

    setErrorMessage(null);
    try {
      const rawText = await jsonFile.text();
      const imported = parseImportedResumeJson(rawText);
      setResume(imported.resume);
      if (imported.layout) {
        setLayout((prev) => ({ ...prev, ...imported.layout }));
      }
      showStatus(`Imported "${jsonFile.name}".`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to parse resume JSON file. Please verify the file contents.';
      setErrorMessage(msg);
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
      const { exportResumeDocx } = await import('./exportDocx');
      await exportResumeDocx(resume, layout);
      showStatus('Exported ATS-friendly .docx resume locally.');
    } catch {
      setErrorMessage('Failed to generate .docx file. Please check your resume content and try again.');
    } finally {
      setIsExportingDocx(false);
    }
  }

  async function handleGenerateCoverLetter() {
    setErrorMessage(null);
    setIsStagingCoverLetter(true);
    try {
      const emailMatch = resume.contact.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      const phoneMatch = resume.contact.match(/\+?\d[\d\s().-]{6,}\d/);
      const skillsArray = resume.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const targetRole = resume.experience.find((entry) => entry.role.trim())?.role.trim() || undefined;

      await stageHandoffPayload(
        'resume-to-cover-letter',
        'cover-letter',
        {
          fullName: resume.fullName.trim() || 'Alex Morgan',
          email: emailMatch ? emailMatch[0] : undefined,
          phone: phoneMatch ? phoneMatch[0].trim() : undefined,
          summary: resume.summary.trim() || undefined,
          skills: skillsArray.length > 0 ? skillsArray : undefined,
          targetRole,
        },
        'ats-resume'
      );
      window.location.href = '/tools/cover-letter';
    } catch {
      setErrorMessage('Could not stage resume data for the Cover Letter Builder.');
      setIsStagingCoverLetter(false);
    }
  }

  async function handleSaveVersion() {
    if (!getProStatus().isPro) {
      openProModal();
      return;
    }
    setErrorMessage(null);
    try {
      const label = `${resume.fullName.trim() || 'Untitled Resume'} (${new Date().toLocaleTimeString()})`;
      await saveRecord({
        id: crypto.randomUUID(),
        category: 'resumes',
        name: label,
        updatedAt: new Date().toISOString(),
        payload: resume,
      });
      setVersions(await listRecords('resumes'));
      showStatus(`Saved "${label}" to local browser storage.`);
    } catch {
      setErrorMessage('Could not save resume version to IndexedDB.');
    }
  }

  function handleLoadVersion(record: SavedRecord) {
    try {
      const normalized = normalizeResumeData(record.payload);
      setResume(normalized);
      showStatus(`Loaded "${record.name}".`);
    } catch {
      setErrorMessage('Could not load saved resume data.');
    }
  }

  async function handleDeleteVersion(id: string) {
    setErrorMessage(null);
    try {
      await deleteRecord(id);
      setVersions(await listRecords('resumes'));
    } catch {
      setErrorMessage('Could not delete saved resume version.');
    }
  }

  function getSectionCountLabel(key: ResumeSectionKey): string {
    if (key === 'summary') return `${resume.summary.trim().length}c`;
    if (key === 'experience') return `${resume.experience.length}`;
    if (key === 'projects') return `${resume.projects.length}`;
    if (key === 'education') return `${resume.education.length}`;
    return `${skillCount}`;
  }

  function renderSectionEditor(sectionKey: ResumeSectionKey) {
    const isVisible = resume.visibleSections[sectionKey];
    const hiddenSuffix = isVisible ? '' : ' · Hidden';

    if (sectionKey === 'summary') {
      return (
        <InspectorSection
          key="editor-summary"
          title="Summary"
          badge={`${resume.summary.trim().length} chars${hiddenSuffix}`}
        >
          <div className={isVisible ? '' : 'opacity-60'}>
            <label htmlFor="ats-summary" className="sr-only">
              Professional Summary
            </label>
            <textarea
              id="ats-summary"
              rows={3}
              value={resume.summary}
              onChange={(e) => setResume({ ...resume, summary: e.target.value })}
              placeholder="Concise 2-3 sentence summary highlighting role, domain, and measurable impact..."
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
            />
          </div>
        </InspectorSection>
      );
    }

    if (sectionKey === 'experience') {
      return (
        <InspectorSection
          key="editor-experience"
          title="Experience"
          badge={`${resume.experience.length}${hiddenSuffix}`}
          action={
            <button
              type="button"
              onClick={addExperience}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          }
        >
          <div className={`space-y-3 ${isVisible ? '' : 'opacity-60'}`}>
            {resume.experience.length === 0 && (
              <p className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-center text-xs text-zinc-500">
                No experience entries yet. Click &ldquo;Add&rdquo; to insert a role.
              </p>
            )}

            {resume.experience.map((entry, index) => (
              <div
                key={entry.id}
                className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {entry.role.trim() || `Role #${index + 1}`}
                    {entry.company.trim() ? ` · ${entry.company.trim()}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveExperience(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move experience ${index + 1} up`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveExperience(index, 1)}
                      disabled={index === resume.experience.length - 1}
                      aria-label={`Move experience ${index + 1} down`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeExperience(index)}
                      aria-label={`Remove experience ${index + 1}`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-500 hover:border-rose-500/40 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Job Title
                    </label>
                    <input
                      value={entry.role}
                      onChange={(e) => updateExperience(index, { role: e.target.value })}
                      placeholder="Senior Frontend Engineer"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Company
                    </label>
                    <input
                      value={entry.company}
                      onChange={(e) => updateExperience(index, { company: e.target.value })}
                      placeholder="Acme Corp"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Location
                    </label>
                    <input
                      value={entry.location}
                      onChange={(e) => updateExperience(index, { location: e.target.value })}
                      placeholder="Jakarta, ID or Remote"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Date Range
                    </label>
                    <input
                      value={entry.dateRange}
                      onChange={(e) => updateExperience(index, { dateRange: e.target.value })}
                      placeholder="2023–Present"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Bullets
                    </span>
                    <button
                      type="button"
                      onClick={() => addExperienceBullet(index)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Bullet</span>
                    </button>
                  </div>

                  {entry.bullets.map((bullet, bulletIndex) => (
                    <div key={`${entry.id}-bullet-${bulletIndex}`}>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-zinc-400">•</span>
                        <input
                          value={bullet}
                          onChange={(e) => updateExperienceBullet(index, bulletIndex, e.target.value)}
                          onPaste={(e) => handleExperienceBulletPaste(e, index, bulletIndex)}
                          placeholder="Quantified achievement starting with an action verb..."
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeExperienceBullet(index, bulletIndex)}
                          aria-label={`Remove experience bullet ${bulletIndex + 1}`}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-rose-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <BulletLintFeedback text={bullet} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </InspectorSection>
      );
    }

    if (sectionKey === 'projects') {
      return (
        <InspectorSection
          key="editor-projects"
          title="Projects"
          badge={`${resume.projects.length}${hiddenSuffix}`}
          action={
            <button
              type="button"
              onClick={addProject}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          }
        >
          <div className={`space-y-3 ${isVisible ? '' : 'opacity-60'}`}>
            {resume.projects.length === 0 && (
              <p className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-center text-xs text-zinc-500">
                No projects yet. Click &ldquo;Add&rdquo; to showcase shipped work or open-source builds.
              </p>
            )}

            {resume.projects.map((entry, index) => (
              <div
                key={entry.id}
                className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {entry.name.trim() || `Project #${index + 1}`}
                    {entry.role.trim() ? ` · ${entry.role.trim()}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveProject(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move project ${index + 1} up`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveProject(index, 1)}
                      disabled={index === resume.projects.length - 1}
                      aria-label={`Move project ${index + 1} down`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeProject(index)}
                      aria-label={`Remove project ${index + 1}`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-500 hover:border-rose-500/40 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Project Name
                    </label>
                    <input
                      value={entry.name}
                      onChange={(e) => updateProject(index, { name: e.target.value })}
                      placeholder="LocalKit Workbench"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Role / Tech Stack
                    </label>
                    <input
                      value={entry.role}
                      onChange={(e) => updateProject(index, { role: e.target.value })}
                      placeholder="Creator · TypeScript, React"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Date
                    </label>
                    <input
                      value={entry.dateRange}
                      onChange={(e) => updateProject(index, { dateRange: e.target.value })}
                      placeholder="2024–Present"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Link / URL
                    </label>
                    <input
                      value={entry.link}
                      onChange={(e) => updateProject(index, { link: e.target.value })}
                      placeholder="github.com/handle/repo"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Bullets
                    </span>
                    <button
                      type="button"
                      onClick={() => addProjectBullet(index)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Bullet</span>
                    </button>
                  </div>

                  {entry.bullets.map((bullet, bulletIndex) => (
                    <div key={`${entry.id}-pbullet-${bulletIndex}`}>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-zinc-400">•</span>
                        <input
                          value={bullet}
                          onChange={(e) => updateProjectBullet(index, bulletIndex, e.target.value)}
                          onPaste={(e) => handleProjectBulletPaste(e, index, bulletIndex)}
                          placeholder="Quantified technical outcome or adoption metric..."
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeProjectBullet(index, bulletIndex)}
                          aria-label={`Remove project bullet ${bulletIndex + 1}`}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-rose-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <BulletLintFeedback text={bullet} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </InspectorSection>
      );
    }

    if (sectionKey === 'education') {
      return (
        <InspectorSection
          key="editor-education"
          title="Education"
          badge={`${resume.education.length}${hiddenSuffix}`}
          action={
            <button
              type="button"
              onClick={addEducation}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          }
        >
          <div className={`space-y-3 ${isVisible ? '' : 'opacity-60'}`}>
            {resume.education.length === 0 && (
              <p className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-center text-xs text-zinc-500">
                No education entries yet. Click &ldquo;Add&rdquo; to add a degree or certification.
              </p>
            )}

            {resume.education.map((entry, index) => (
              <div
                key={entry.id}
                className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {entry.degree.trim() || `Education #${index + 1}`}
                    {entry.institution.trim() ? ` · ${entry.institution.trim()}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveEducation(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move education ${index + 1} up`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveEducation(index, 1)}
                      disabled={index === resume.education.length - 1}
                      aria-label={`Move education ${index + 1} down`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEducation(index)}
                      aria-label={`Remove education ${index + 1}`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-500 hover:border-rose-500/40 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Degree / Program
                    </label>
                    <input
                      value={entry.degree}
                      onChange={(e) => updateEducation(index, { degree: e.target.value })}
                      placeholder="B.S. in Computer Science"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Institution
                    </label>
                    <input
                      value={entry.institution}
                      onChange={(e) => updateEducation(index, { institution: e.target.value })}
                      placeholder="Universitas Indonesia"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Location
                    </label>
                    <input
                      value={entry.location}
                      onChange={(e) => updateEducation(index, { location: e.target.value })}
                      placeholder="Depok, ID"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Date Range
                    </label>
                    <input
                      value={entry.dateRange}
                      onChange={(e) => updateEducation(index, { dateRange: e.target.value })}
                      placeholder="2016–2020"
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Details (Honors, GPA, Coursework)
                  </label>
                  <input
                    value={entry.details}
                    onChange={(e) => updateEducation(index, { details: e.target.value })}
                    placeholder="Cum Laude, Focus in Distributed Systems"
                    className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </InspectorSection>
      );
    }

    return (
      <InspectorSection
        key="editor-skills"
        title="Skills"
        badge={`${skillCount} items${hiddenSuffix}`}
      >
        <div className={isVisible ? '' : 'opacity-60'}>
          <label htmlFor="ats-skills" className="sr-only">
            Skills
          </label>
          <textarea
            id="ats-skills"
            rows={2}
            value={resume.skills}
            onChange={(e) => setResume({ ...resume, skills: e.target.value })}
            placeholder="Comma-separated skills (e.g. TypeScript, React, SQL, Docker)"
            className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
          />
        </div>
      </InspectorSection>
    );
  }

  const scoreTone = keywordReport ? getScoreTone(keywordReport.score) : null;

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start print:block">
      <DropOverlay
        onDropFiles={importResumeFiles}
        title="Drop JSON resume to import"
        subtitle="Validates and normalizes schema completely locally in your browser"
        acceptLabel="LocalKit Resume JSON or JSON Resume • 0B uploaded"
      />

      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) {
            importResumeFiles(files);
          }
          e.target.value = '';
        }}
      />

      <aside className="no-print w-full min-w-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:w-[440px] lg:shrink-0 xl:w-[468px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
              Resume Inspector
            </h2>
            <span
              title={`Bullets: ${lintSummary.totalBullets} | Weak verbs: ${lintSummary.weakVerbCount} | No metrics: ${lintSummary.noMetricsCount} | >${MAX_BULLET_CHARS} chars: ${lintSummary.tooLongCount}`}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                lintSummary.totalWarnings > 0
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {lintSummary.totalWarnings > 0 ? (
                <AlertTriangle className="h-2.5 w-2.5" />
              ) : (
                <Check className="h-2.5 w-2.5" />
              )}
              <span>
                {lintSummary.totalWarnings}{' '}
                {lintSummary.totalWarnings === 1 ? 'LINT WARN' : 'LINT WARNS'}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setResume(DEFAULT_RESUME);
              setLayout(DEFAULT_LAYOUT_SETTINGS);
              showStatus('Reset to default sample resume.');
            }}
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
              <span>Export ATS PDF</span>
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
                <Lock className="h-3 w-3 shrink-0" />
              )}
              <span>
                {isExportingDocx ? 'Generating...' : isPro ? 'Export .docx' : '.docx (Pro)'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Download className="h-3 w-3 shrink-0" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Upload className="h-3 w-3 shrink-0" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={handleSaveVersion}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {isPro ? <Save className="h-3 w-3 shrink-0" /> : <Lock className="h-3 w-3 shrink-0" />}
              <span>{isPro ? 'Save' : 'Save (Pro)'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleGenerateCoverLetter}
            disabled={isStagingCoverLetter}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
          >
            {isStagingCoverLetter ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{isStagingCoverLetter ? 'Preparing Cover Letter...' : 'Generate Cover Letter'}</span>
            {!isStagingCoverLetter && <ArrowRight className="h-3.5 w-3.5 shrink-0" />}
          </button>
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

        <InspectorSection title="Header & Contact" defaultOpen={true}>
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="ats-full-name"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Full Name
              </label>
              <input
                id="ats-full-name"
                value={resume.fullName}
                onChange={(e) => setResume({ ...resume, fullName: e.target.value })}
                placeholder="Alex Morgan"
                className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ats-contact"
                className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Contact Line
              </label>
              <input
                id="ats-contact"
                value={resume.contact}
                onChange={(e) => setResume({ ...resume, contact: e.target.value })}
                placeholder="City, Country | email@domain.com | linkedin.com/in/handle"
                className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Sections Order & Visibility"
          badge={`${visibleSectionCount}/${resume.sectionOrder.length}`}
          defaultOpen={true}
        >
          <div className="space-y-1.5">
            {resume.sectionOrder.map((sectionKey, index) => {
              const visible = resume.visibleSections[sectionKey];
              return (
                <div
                  key={sectionKey}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                    visible
                      ? 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]'
                      : 'border-dashed border-zinc-200/70 dark:border-zinc-800/70 bg-transparent opacity-65'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSectionVisibility(sectionKey)}
                      aria-pressed={visible}
                      aria-label={`Toggle ${SECTION_LABELS[sectionKey]} section visibility`}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                        visible
                          ? 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 bg-transparent text-zinc-400 dark:text-zinc-600'
                      }`}
                    >
                      {visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </button>
                    <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      {SECTION_LABELS[sectionKey]}
                    </span>
                    <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1 py-0.2 font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {getSectionCountLabel(sectionKey)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSection(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${SECTION_LABELS[sectionKey]} section up`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(index, 1)}
                      disabled={index === resume.sectionOrder.length - 1}
                      aria-label={`Move ${SECTION_LABELS[sectionKey]} section down`}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-35 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </InspectorSection>

        <InspectorSection
          title="JD Keyword Match"
          badge={keywordReport ? `${keywordReport.score}%` : undefined}
          defaultOpen={true}
          action={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setJobDesc(SAMPLE_JOB_DESCRIPTION)}
                className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                Sample JD
              </button>
              {jobDesc.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setJobDesc('')}
                  className="text-[10px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  Clear
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-3">
            <label htmlFor="ats-job-desc" className="sr-only">
              Target Job Description
            </label>
            <textarea
              id="ats-job-desc"
              rows={3}
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Paste a job description to score keyword coverage and click missing terms to add them to Skills..."
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
            />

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

                {keywordReport.missing.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Missing — Click to add to Skills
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

                {keywordReport.matched.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Matched
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {keywordReport.matched.map((item) => (
                        <span
                          key={item.key}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                        >
                          <Check className="h-2.5 w-2.5" />
                          <span>{item.label}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {keywordReport.total === 0 && (
                  <p className="text-xs text-zinc-500">
                    Paste a longer job description with technical or domain terms to extract keywords.
                  </p>
                )}
              </div>
            )}
          </div>
        </InspectorSection>

        {resume.sectionOrder.map((sectionKey) => renderSectionEditor(sectionKey))}

        <InspectorSection
          title="Saved Local Versions"
          badge={`${versions.length}`}
          defaultOpen={versions.length > 0}
        >
          {versions.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No saved versions in IndexedDB yet. Use &ldquo;Save&rdquo; above to snapshot a resume locally.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {versions.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadVersion(v)}
                    className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {v.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVersion(v.id)}
                    aria-label={`Delete saved version ${v.name}`}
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

      <ResumePaperStage
        resume={resume}
        layout={layout}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onLayoutChange={updateLayout}
      />
    </div>
  );
}
