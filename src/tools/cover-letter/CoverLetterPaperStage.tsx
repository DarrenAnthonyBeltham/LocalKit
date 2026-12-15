import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import type { PaperSize, ResumeDensity, ResumeFont } from '../ats-resume/types';
import { buildSalutation } from './generator';
import {
  buildContactLine,
  type CoverLetterData,
  type CoverLetterLayoutSettings,
} from './types';

export interface CoverLetterPaperStageProps {
  letter: CoverLetterData;
  layout: CoverLetterLayoutSettings;
  onLayoutChange: (patch: Partial<CoverLetterLayoutSettings>) => void;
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
    metaMt: string;
    bodyMt: string;
    paragraphGap: string;
    bodyText: string;
  }
> = {
  compact: {
    paperPad: 'p-10',
    headerPb: 'pb-3',
    nameText: 'text-xl',
    contactText: 'text-[11px]',
    metaMt: 'mt-5',
    bodyMt: 'mt-5',
    paragraphGap: 'space-y-3',
    bodyText: 'text-[13px] leading-relaxed',
  },
  balanced: {
    paperPad: 'p-14',
    headerPb: 'pb-4',
    nameText: 'text-2xl',
    contactText: 'text-xs',
    metaMt: 'mt-7',
    bodyMt: 'mt-6',
    paragraphGap: 'space-y-4',
    bodyText: 'text-[14px] leading-relaxed',
  },
  airy: {
    paperPad: 'p-16',
    headerPb: 'pb-5',
    nameText: 'text-[26px]',
    contactText: 'text-[13px]',
    metaMt: 'mt-8',
    bodyMt: 'mt-7',
    paragraphGap: 'space-y-5',
    bodyText: 'text-[15px] leading-loose',
  },
};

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

export default function CoverLetterPaperStage({
  letter,
  layout,
  onLayoutChange,
}: CoverLetterPaperStageProps) {
  const stageBodyRef = useRef<HTMLDivElement | null>(null);
  const paperContentRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(860);
  const [contentHeight, setContentHeight] = useState(0);
  const [copiedText, setCopiedText] = useState(false);

  const paper = PAPER_DIMENSIONS[layout.paperSize];
  const density = DENSITY_CLASSES[layout.density];
  const contactLine = useMemo(() => buildContactLine(letter), [letter]);
  const salutation = useMemo(
    () => buildSalutation(letter.hiringManager, letter.tone),
    [letter.hiringManager, letter.tone]
  );

  const plainText = useMemo(() => {
    const blocks: string[] = [];
    blocks.push(letter.fullName.trim() || 'Your Name');
    if (contactLine) blocks.push(contactLine);
    blocks.push('');
    if (letter.date.trim()) blocks.push(letter.date.trim());
    if (letter.hiringManager.trim()) blocks.push(letter.hiringManager.trim());
    if (letter.companyName.trim()) blocks.push(letter.companyName.trim());
    if (letter.targetRole.trim()) blocks.push(`Re: Application for ${letter.targetRole.trim()}`);
    blocks.push('');
    blocks.push(salutation);
    blocks.push('');
    if (letter.opening.trim()) {
      blocks.push(letter.opening.trim());
      blocks.push('');
    }
    if (letter.body.trim()) {
      blocks.push(letter.body.trim());
      blocks.push('');
    }
    if (letter.closing.trim()) {
      blocks.push(letter.closing.trim());
      blocks.push('');
    }
    blocks.push(letter.signOff.trim() || 'Sincerely,');
    blocks.push(letter.fullName.trim() || 'Your Name');
    return blocks.join('\n');
  }, [letter, contactLine, salutation]);

  const wordCount = useMemo(() => {
    const bodyWords = `${letter.opening} ${letter.body} ${letter.closing}`
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return bodyWords.length;
  }, [letter.opening, letter.body, letter.closing]);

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
  }, [letter, layout]);

  async function handleCopyPlainText() {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {}
  }

  const availableWidth = Math.max(280, stageWidth - 32);
  const scale = Math.min(1, availableWidth / paper.widthPx);
  const renderedPaperHeight = Math.max(paper.page1HeightPx, contentHeight);
  const scaledWrapperHeight = Math.ceil(renderedPaperHeight * scale);
  const scaledWrapperWidth = Math.ceil(paper.widthPx * scale);
  const pageFillPct = Math.round((contentHeight / paper.page1HeightPx) * 100);
  const isOverflowingPage1 = contentHeight > paper.page1HeightPx + 4;

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] print:overflow-visible print:border-0 print:bg-white">
      <style media="print">
        {`@page { size: ${paper.cssPageSize}; margin: 12mm; }`}
      </style>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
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

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
          <button
            type="button"
            onClick={handleCopyPlainText}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            {copiedText ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
          </button>

          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 text-zinc-600 dark:text-zinc-400">
            {wordCount}W
          </span>
          <span
            className={`rounded border px-2 py-0.5 font-medium ${
              isOverflowingPage1
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {isOverflowingPage1 ? 'PG 1 OVERFLOW' : `PG 1 · ${Math.min(100, pageFillPct)}%`}
          </span>
          {scale < 0.99 && (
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
          className="relative mx-auto print:h-auto! print:w-full!"
          style={{
            width: `${scaledWrapperWidth}px`,
            height: `${scaledWrapperHeight}px`,
          }}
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
              <header className={`border-b border-zinc-900 ${density.headerPb}`}>
                <h2 className={`break-words font-bold uppercase tracking-wide text-zinc-950 ${density.nameText}`}>
                  {letter.fullName.trim() || 'Your Name'}
                </h2>
                {contactLine && (
                  <p className={`mt-1 break-words text-zinc-600 ${density.contactText}`}>
                    {contactLine}
                  </p>
                )}
              </header>

              <div className={`${density.metaMt} space-y-1 ${density.bodyText} text-zinc-800`}>
                {letter.date.trim() && (
                  <p className="text-zinc-500">{letter.date}</p>
                )}
                <div className="pt-2">
                  <p className="font-semibold text-zinc-950">
                    {letter.hiringManager.trim() || 'Hiring Manager'}
                  </p>
                  {letter.companyName.trim() && (
                    <p className="text-zinc-800">{letter.companyName}</p>
                  )}
                  {letter.targetRole.trim() && (
                    <p className="mt-1 font-semibold text-zinc-950">
                      Re: Application for {letter.targetRole}
                    </p>
                  )}
                </div>
              </div>

              <div className={`${density.bodyMt} ${density.paragraphGap} ${density.bodyText} text-zinc-900`}>
                <p className="font-medium text-zinc-950">{salutation}</p>

                {letter.opening.trim() && (
                  <p className="whitespace-pre-line break-words">{letter.opening}</p>
                )}

                {letter.body.trim() && (
                  <p className="whitespace-pre-line break-words">{letter.body}</p>
                )}

                {letter.closing.trim() && (
                  <p className="whitespace-pre-line break-words">{letter.closing}</p>
                )}

                <div className="avoid-break pt-3">
                  <p className="text-zinc-800">{letter.signOff.trim() || 'Sincerely,'}</p>
                  <p className="mt-4 font-bold text-zinc-950">
                    {letter.fullName.trim() || 'Your Name'}
                  </p>
                </div>
              </div>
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
      </div>
    </div>
  );
}
