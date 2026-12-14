import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, FileCode2, FileText } from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import { buildAtsXrayReport } from './atsXray';
import {
  SECTION_LABELS,
  type PaperSize,
  type ResumeData,
  type ResumeDensity,
  type ResumeFont,
  type ResumeLayoutSettings,
} from './types';

export type StageViewMode = 'formatted' | 'xray';

export interface ResumePaperStageProps {
  resume: ResumeData;
  layout: ResumeLayoutSettings;
  viewMode: StageViewMode;
  onViewModeChange: (mode: StageViewMode) => void;
  onLayoutChange: (patch: Partial<ResumeLayoutSettings>) => void;
}

const PAPER_DIMENSIONS: Record<
  PaperSize,
  {
    widthPx: number;
    page1HeightPx: number;
    label: string;
    metricLabel: string;
    cssPageSize: string;
  }
> = {
  a4: {
    widthPx: 794,
    page1HeightPx: 1122,
    label: 'A4',
    metricLabel: '297MM · 1122PX',
    cssPageSize: 'A4',
  },
  letter: {
    widthPx: 816,
    page1HeightPx: 1056,
    label: 'US Letter',
    metricLabel: '11IN · 1056PX',
    cssPageSize: 'letter',
  },
};

const FONT_STYLE_MAP: Record<ResumeFont, string> = {
  sans: "'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', Times, serif",
  helvetica: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

const DENSITY_CLASSES: Record<
  ResumeDensity,
  {
    paperPad: string;
    headerPb: string;
    nameText: string;
    contactText: string;
    sectionMt: string;
    sectionHeading: string;
    bodyText: string;
    entryListGap: string;
    bulletListMt: string;
    bulletGap: string;
  }
> = {
  compact: {
    paperPad: 'p-8',
    headerPb: 'pb-2',
    nameText: 'text-xl',
    contactText: 'text-[11px]',
    sectionMt: 'mt-3.5',
    sectionHeading: 'text-[11px] pb-0.5',
    bodyText: 'text-[12.5px] leading-snug',
    entryListGap: 'mt-2 space-y-2.5',
    bulletListMt: 'mt-1',
    bulletGap: 'space-y-0.5',
  },
  balanced: {
    paperPad: 'p-11',
    headerPb: 'pb-3',
    nameText: 'text-2xl',
    contactText: 'text-xs',
    sectionMt: 'mt-5',
    sectionHeading: 'text-xs pb-1',
    bodyText: 'text-[13.5px] leading-relaxed',
    entryListGap: 'mt-2.5 space-y-3.5',
    bulletListMt: 'mt-1.5',
    bulletGap: 'space-y-1',
  },
  airy: {
    paperPad: 'p-14',
    headerPb: 'pb-4',
    nameText: 'text-[26px]',
    contactText: 'text-[13px]',
    sectionMt: 'mt-6',
    sectionHeading: 'text-xs pb-1.5',
    bodyText: 'text-[14.5px] leading-relaxed',
    entryListGap: 'mt-3 space-y-4',
    bulletListMt: 'mt-2',
    bulletGap: 'space-y-1.5',
  },
};

const VIEW_OPTIONS = [
  { value: 'formatted' as const, label: 'Formatted View' },
  { value: 'xray' as const, label: 'ATS Robot X-Ray' },
];

const PAPER_OPTIONS = [
  { value: 'a4' as const, label: 'A4' },
  { value: 'letter' as const, label: 'US Letter' },
];

const DENSITY_OPTIONS = [
  { value: 'compact' as const, label: 'Compact' },
  { value: 'balanced' as const, label: 'Balanced' },
  { value: 'airy' as const, label: 'Airy' },
];

const FONT_OPTIONS: readonly { value: ResumeFont; label: string }[] = [
  { value: 'sans', label: 'Sans (Inter/System)' },
  { value: 'serif', label: 'Serif (Georgia)' },
  { value: 'helvetica', label: 'Helvetica / Arial' },
  { value: 'mono', label: 'Mono (JetBrains)' },
];

export default function ResumePaperStage({
  resume,
  layout,
  viewMode,
  onViewModeChange,
  onLayoutChange,
}: ResumePaperStageProps) {
  const stageBodyRef = useRef<HTMLDivElement | null>(null);
  const paperContentRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(860);
  const [contentHeight, setContentHeight] = useState(0);
  const [copiedXray, setCopiedXray] = useState(false);

  const paper = PAPER_DIMENSIONS[layout.paperSize];
  const density = DENSITY_CLASSES[layout.density];
  const xray = useMemo(() => buildAtsXrayReport(resume), [resume]);

  useEffect(() => {
    const stageEl = stageBodyRef.current;
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setStageWidth(entry.contentRect.width);
    });
    observer.observe(stageEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (viewMode !== 'formatted') return;
    const contentEl = paperContentRef.current;
    if (!contentEl) return;
    const measure = () => {
      const nextHeight = contentEl.scrollHeight;
      if (nextHeight > 0) {
        setContentHeight(nextHeight);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [resume, layout, viewMode]);

  const availableWidth = Math.max(280, stageWidth - 32);
  const scale = Math.min(1, availableWidth / paper.widthPx);
  const renderedPaperHeight = Math.max(paper.page1HeightPx, contentHeight);
  const scaledWrapperHeight = Math.ceil(renderedPaperHeight * scale);
  const scaledWrapperWidth = Math.ceil(paper.widthPx * scale);
  const pageFillPct = Math.round((contentHeight / paper.page1HeightPx) * 100);
  const isOverflowingPage1 = contentHeight > paper.page1HeightPx + 4;
  const pageEstimate = Math.max(1, Math.ceil(Math.max(1, contentHeight) / paper.page1HeightPx));

  async function handleCopyXray() {
    try {
      await navigator.clipboard.writeText(xray.plainText);
      setCopiedXray(true);
      window.setTimeout(() => setCopiedXray(false), 1800);
    } catch {}
  }

  function renderSectionContent(sectionKey: ResumeData['sectionOrder'][number]) {
    if (!resume.visibleSections[sectionKey]) return null;

    if (sectionKey === 'summary') {
      if (!resume.summary.trim()) return null;
      return (
        <section key="summary" className={`avoid-break ${density.sectionMt}`}>
          <h3
            className={`border-b border-zinc-300 font-bold uppercase tracking-wider text-zinc-950 ${density.sectionHeading}`}
          >
            Summary
          </h3>
          <p className={`mt-2 break-words text-zinc-900 ${density.bodyText}`}>{resume.summary}</p>
        </section>
      );
    }

    if (sectionKey === 'experience') {
      const visibleItems = resume.experience.filter(
        (entry) =>
          entry.role.trim() ||
          entry.company.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );
      if (visibleItems.length === 0) return null;

      return (
        <section key="experience" className={density.sectionMt}>
          <h3
            className={`border-b border-zinc-300 font-bold uppercase tracking-wider text-zinc-950 ${density.sectionHeading}`}
          >
            Experience
          </h3>
          <div className={density.entryListGap}>
            {visibleItems.map((entry) => {
              const cleanBullets = entry.bullets.map((b) => b.trim()).filter(Boolean);
              return (
                <div key={entry.id} className="avoid-break">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <p className={`${density.bodyText} text-zinc-900`}>
                      {entry.role.trim() && <span className="font-bold">{entry.role}</span>}
                      {entry.company.trim() && (
                        <span>{entry.role.trim() ? ` — ${entry.company}` : entry.company}</span>
                      )}
                      {entry.location.trim() && (
                        <span className="italic text-zinc-600"> | {entry.location}</span>
                      )}
                    </p>
                    {entry.dateRange.trim() && (
                      <span className="shrink-0 text-xs text-zinc-600">{entry.dateRange}</span>
                    )}
                  </div>
                  {cleanBullets.length > 0 && (
                    <ul
                      className={`list-disc pl-5 text-zinc-900 ${density.bulletListMt} ${density.bulletGap} ${density.bodyText}`}
                    >
                      {cleanBullets.map((bullet, bulletIdx) => (
                        <li key={`${entry.id}-preview-b-${bulletIdx}`} className="break-words">
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (sectionKey === 'projects') {
      const visibleItems = resume.projects.filter(
        (entry) =>
          entry.name.trim() ||
          entry.role.trim() ||
          entry.dateRange.trim() ||
          entry.link.trim() ||
          entry.bullets.some((b) => b.trim().length > 0)
      );
      if (visibleItems.length === 0) return null;

      return (
        <section key="projects" className={density.sectionMt}>
          <h3
            className={`border-b border-zinc-300 font-bold uppercase tracking-wider text-zinc-950 ${density.sectionHeading}`}
          >
            Projects
          </h3>
          <div className={density.entryListGap}>
            {visibleItems.map((entry) => {
              const cleanBullets = entry.bullets.map((b) => b.trim()).filter(Boolean);
              return (
                <div key={entry.id} className="avoid-break">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <p className={`${density.bodyText} text-zinc-900`}>
                      {entry.name.trim() && <span className="font-bold">{entry.name}</span>}
                      {entry.role.trim() && (
                        <span>{entry.name.trim() ? ` — ${entry.role}` : entry.role}</span>
                      )}
                      {entry.link.trim() && (
                        <span className="italic text-zinc-600"> | {entry.link}</span>
                      )}
                    </p>
                    {entry.dateRange.trim() && (
                      <span className="shrink-0 text-xs text-zinc-600">{entry.dateRange}</span>
                    )}
                  </div>
                  {cleanBullets.length > 0 && (
                    <ul
                      className={`list-disc pl-5 text-zinc-900 ${density.bulletListMt} ${density.bulletGap} ${density.bodyText}`}
                    >
                      {cleanBullets.map((bullet, bulletIdx) => (
                        <li key={`${entry.id}-preview-pb-${bulletIdx}`} className="break-words">
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (sectionKey === 'education') {
      const visibleItems = resume.education.filter(
        (entry) =>
          entry.degree.trim() ||
          entry.institution.trim() ||
          entry.location.trim() ||
          entry.dateRange.trim() ||
          entry.details.trim()
      );
      if (visibleItems.length === 0) return null;

      return (
        <section key="education" className={density.sectionMt}>
          <h3
            className={`border-b border-zinc-300 font-bold uppercase tracking-wider text-zinc-950 ${density.sectionHeading}`}
          >
            Education
          </h3>
          <div className={density.entryListGap}>
            {visibleItems.map((entry) => (
              <div key={entry.id} className="avoid-break">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <p className={`${density.bodyText} text-zinc-900`}>
                    {entry.degree.trim() && <span className="font-bold">{entry.degree}</span>}
                    {entry.institution.trim() && (
                      <span>
                        {entry.degree.trim() ? ` — ${entry.institution}` : entry.institution}
                      </span>
                    )}
                    {entry.location.trim() && (
                      <span className="italic text-zinc-600"> | {entry.location}</span>
                    )}
                  </p>
                  {entry.dateRange.trim() && (
                    <span className="shrink-0 text-xs text-zinc-600">{entry.dateRange}</span>
                  )}
                </div>
                {entry.details.trim() && (
                  <p className={`mt-1 break-words text-zinc-700 ${density.bodyText}`}>
                    {entry.details}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (sectionKey === 'skills') {
      if (!resume.skills.trim()) return null;
      return (
        <section key="skills" className={`avoid-break ${density.sectionMt}`}>
          <h3
            className={`border-b border-zinc-300 font-bold uppercase tracking-wider text-zinc-950 ${density.sectionHeading}`}
          >
            Skills
          </h3>
          <p className={`mt-2 break-words text-zinc-900 ${density.bodyText}`}>{resume.skills}</p>
        </section>
      );
    }

    return null;
  }

  const xrayLines = xray.plainText.split('\n');

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] print:overflow-visible print:border-0 print:bg-white">
      <style media="print">
        {`@page { size: ${paper.cssPageSize}; margin: 12mm; }`}
      </style>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            options={VIEW_OPTIONS}
            value={viewMode}
            onChange={onViewModeChange}
            ariaLabel="Resume preview view mode"
          />

          <SegmentedControl
            options={PAPER_OPTIONS}
            value={layout.paperSize}
            onChange={(paperSize) => onLayoutChange({ paperSize })}
            ariaLabel="Paper size"
          />

          <SegmentedControl
            options={DENSITY_OPTIONS}
            value={layout.density}
            onChange={(nextDensity) => onLayoutChange({ density: nextDensity })}
            ariaLabel="Layout density"
          />

          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only">ATS-safe font family</span>
            <select
              aria-label="ATS-safe font family"
              value={layout.font}
              onChange={(e) => onLayoutChange({ font: e.target.value as ResumeFont })}
              className="h-8 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 outline-none hover:border-zinc-300 dark:hover:border-zinc-700"
            >
              {FONT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 text-zinc-600 dark:text-zinc-400">
            {xray.wordCount}W
          </span>
          <span
            className={`rounded border px-2 py-0.5 font-medium ${
              isOverflowingPage1
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {isOverflowingPage1
              ? `PG 1 OVERFLOW · ${pageEstimate} PG`
              : `PG 1 · ${Math.min(100, pageFillPct)}%`}
          </span>
          {scale < 0.99 && viewMode === 'formatted' && (
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 text-zinc-500 dark:text-zinc-400">
              {Math.round(scale * 100)}%
            </span>
          )}
        </div>
      </div>

      <div
        ref={stageBodyRef}
        className="workbench-canvas flex min-h-[680px] flex-1 flex-col items-center overflow-x-hidden px-4 py-6 print:block print:min-h-0 print:bg-white print:bg-none print:p-0"
      >
        <div
          className={
            viewMode === 'formatted'
              ? 'relative mx-auto print:h-auto! print:w-full!'
              : 'hidden print:block print:h-auto! print:w-full!'
          }
          style={
            viewMode === 'formatted'
              ? {
                  width: `${scaledWrapperWidth}px`,
                  height: `${scaledWrapperHeight}px`,
                }
              : undefined
          }
        >
          <article
            className="print-only-container relative origin-top-left border border-zinc-200/90 bg-white text-zinc-900 shadow-lg shadow-zinc-950/5 dark:border-zinc-700/80 print:min-h-0! print:w-full! print:transform-none!"
            style={{
              width: `${paper.widthPx}px`,
              minHeight: `${paper.page1HeightPx}px`,
              transform: scale < 1 ? `scale(${scale})` : undefined,
              fontFamily: FONT_STYLE_MAP[layout.font],
            }}
          >
            <div ref={paperContentRef} className={`${density.paperPad} print:p-0`}>
              <header className={`border-b border-zinc-900 text-center ${density.headerPb}`}>
                <h2 className={`break-words font-bold uppercase tracking-wide text-zinc-950 ${density.nameText}`}>
                  {resume.fullName.trim() || 'Your Name'}
                </h2>
                {resume.contact.trim() && (
                  <p className={`mt-1 break-words text-zinc-700 ${density.contactText}`}>
                    {resume.contact}
                  </p>
                )}
              </header>

              {resume.sectionOrder.map((sectionKey) => renderSectionContent(sectionKey))}
            </div>

            <div
              aria-hidden="true"
              className="no-print pointer-events-none absolute inset-x-0 z-10 flex items-center"
              style={{ top: `${paper.page1HeightPx}px`, transform: 'translateY(-50%)' }}
            >
              <div
                className={`w-full border-t border-dashed ${
                  isOverflowingPage1 ? 'border-amber-500/80' : 'border-zinc-400/75'
                }`}
              />
              <span
                className={`absolute right-3 inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider shadow-xs ${
                  isOverflowingPage1
                    ? 'border-amber-500/50 bg-amber-50 text-amber-800'
                    : 'border-zinc-300 bg-white/95 text-zinc-600'
                }`}
              >
                <span>PAGE 1 CUTOFF</span>
                <span className="opacity-70">{paper.metricLabel}</span>
              </span>
            </div>
          </article>
        </div>

        {viewMode === 'xray' && (
          <div className="no-print w-full max-w-4xl space-y-4">
            <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                  <div>
                    <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-950 dark:text-white">
                      ATS Robot X-Ray — Stripped Linear Plain Text
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Exact reading order extracted by applicant tracking parsers with all visual chrome removed.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyXray}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  {copiedXray ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedXray ? 'Copied Text' : 'Copy Plain Text'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-px bg-zinc-200/80 dark:bg-zinc-800/80 sm:grid-cols-4">
                <div className="bg-white dark:bg-[#111113] px-4 py-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Words
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {xray.wordCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#111113] px-4 py-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Characters
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {xray.charCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#111113] px-4 py-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Lines
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {xray.lineCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#111113] px-4 py-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Active Sections
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {xray.activeSections.length}/{resume.sectionOrder.length}
                  </p>
                </div>
              </div>

              <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Parse Order
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                    00 HEADER
                  </span>
                  {xray.activeSections.map((sec, idx) => (
                    <span
                      key={sec}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300"
                    >
                      {String(idx + 1).padStart(2, '0')} {SECTION_LABELS[sec].toUpperCase()}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/60 p-4 sm:grid-cols-2">
                {xray.checks.map((check) => (
                  <div
                    key={check.id}
                    className="flex items-start gap-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3"
                  >
                    {check.status === 'pass' ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {check.label}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.2 font-mono text-[10px] uppercase ${
                            check.status === 'pass'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {check.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {check.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
              <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  <FileText className="h-3.5 w-3.5" />
                  <span>extracted-resume.txt</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  UTF-8 · PLAIN STREAM
                </span>
              </div>
              <div className="max-h-[680px] overflow-auto bg-zinc-50/70 dark:bg-[#09090B] p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                {xrayLines.map((line, idx) => (
                  <div key={`xray-line-${idx}`} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3">
                    <span className="select-none text-right tabular-nums text-zinc-400 dark:text-zinc-600">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="whitespace-pre-wrap break-words">{line || '\u00A0'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
