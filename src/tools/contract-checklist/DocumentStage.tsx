import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import type { ClauseMatch, HighlightSegment, RiskSeverity } from './types';

export type DocumentViewMode = 'annotated' | 'edit';

export interface ScrollRequest {
  matchId: string;
  nonce: number;
}

interface DocumentStageProps {
  contractText: string;
  documentTitle: string;
  pageCount: number | null;
  viewMode: DocumentViewMode;
  onViewModeChange: (mode: DocumentViewMode) => void;
  onTextChange: (text: string) => void;
  onLoadSample: () => void;
  onTriggerPdfUpload: () => void;
  segments: readonly HighlightSegment[];
  matches: readonly ClauseMatch[];
  wordCount: number;
  activeMatchId: string | null;
  scrollRequest: ScrollRequest | null;
  onSelectMatch: (matchId: string) => void;
  isExtractingPdf: boolean;
}

function getMarkClass(severity: RiskSeverity | undefined, isActive: boolean): string {
  const base =
    'cursor-pointer rounded-xs px-0.5 py-0.2 text-left transition-all underline decoration-2 underline-offset-2';
  const activeRing = isActive
    ? ' ring-2 ring-indigo-600 ring-offset-1 ring-offset-white dark:ring-indigo-400 dark:ring-offset-[#111113]'
    : '';

  if (severity === 'high') {
    return `${base} bg-rose-500/18 text-rose-950 decoration-rose-500 hover:bg-rose-500/28 dark:bg-rose-500/22 dark:text-rose-100 dark:decoration-rose-400${activeRing}`;
  }
  if (severity === 'medium') {
    return `${base} bg-amber-500/20 text-amber-950 decoration-amber-500 hover:bg-amber-500/30 dark:bg-amber-500/22 dark:text-amber-100 dark:decoration-amber-400${activeRing}`;
  }
  return `${base} bg-indigo-500/15 text-indigo-950 decoration-indigo-500 hover:bg-indigo-500/25 dark:bg-indigo-500/22 dark:text-indigo-100 dark:decoration-indigo-400${activeRing}`;
}

export default function DocumentStage({
  contractText,
  documentTitle,
  pageCount,
  viewMode,
  onViewModeChange,
  onTextChange,
  onLoadSample,
  onTriggerPdfUpload,
  segments,
  matches,
  wordCount,
  activeMatchId,
  scrollRequest,
  onSelectMatch,
  isExtractingPdf,
}: DocumentStageProps) {
  const matchRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!scrollRequest || viewMode !== 'annotated') return;
    const target = matchRefs.current.get(scrollRequest.matchId);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [scrollRequest, viewMode]);

  const hasText = contractText.trim().length > 0;
  const activeIndex = activeMatchId
    ? matches.findIndex((item) => item.id === activeMatchId)
    : -1;

  function stepMatch(direction: -1 | 1) {
    if (matches.length === 0) return;
    const current = activeIndex >= 0 ? activeIndex : direction === 1 ? -1 : 0;
    const nextIndex = (current + direction + matches.length) % matches.length;
    const target = matches[nextIndex];
    if (target) {
      onSelectMatch(target.id);
    }
  }

  return (
    <section
      aria-label="Scanned contract document"
      className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111113]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-2.5 dark:border-zinc-800/80">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
            {hasText ? documentTitle || 'Pasted Contract' : 'Contract Document Input'}
          </span>
          {pageCount !== null && hasText && (
            <span className="shrink-0 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            </span>
          )}
          {hasText && (
            <span className="hidden shrink-0 font-mono text-[11px] tabular-readout text-zinc-500 sm:inline dark:text-zinc-400">
              {wordCount.toLocaleString()} words • {matches.length}{' '}
              {matches.length === 1 ? 'flag' : 'flags'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasText && matches.length > 0 && viewMode === 'annotated' && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50 px-1 py-0.5 dark:border-zinc-800/80 dark:bg-[#09090B]">
              <button
                type="button"
                onClick={() => stepMatch(-1)}
                aria-label="Previous flagged clause"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                {activeIndex >= 0 ? `${activeIndex + 1}/${matches.length}` : `${matches.length} flags`}
              </span>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                aria-label="Next flagged clause"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {hasText && (
            <SegmentedControl
              ariaLabel="Document view mode"
              value={viewMode}
              onChange={onViewModeChange}
              options={[
                { value: 'annotated', label: 'Highlighted' },
                { value: 'edit', label: 'Edit Text' },
              ]}
            />
          )}
        </div>
      </div>

      {!hasText || viewMode === 'edit' ? (
        <div className="workbench-canvas flex flex-1 flex-col gap-4 p-4 sm:p-6">
          {!hasText ? (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-4 sm:flex-row sm:items-center dark:border-zinc-800/80 dark:bg-[#111113]">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Paste contract text or drop a PDF anywhere
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Extracts text locally via pdfjs-dist and scans 8 freelance &amp; NDA risk categories in your browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onTriggerPdfUpload}
                  disabled={isExtractingPdf}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isExtractingPdf ? 'Extracting PDF...' : 'Upload .pdf'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLoadSample}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Load Sample Freelance MSA</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-4 py-2.5 dark:border-zinc-800/80 dark:bg-[#111113]">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Editing contract text updates all risk matchers in real time.
              </p>
              <button
                type="button"
                onClick={() => onViewModeChange('annotated')}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
              >
                <span>Inspect Highlighted Clauses</span>
              </button>
            </div>
          )}

          <textarea
            aria-label="Paste or edit contract text"
            value={contractText}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="Paste your Master Services Agreement, Freelance Contract, or NDA clauses here to highlight redline risks immediately..."
            className="min-h-[420px] w-full flex-1 resize-y rounded-xl border border-zinc-200/80 bg-white p-4 font-mono text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-600"
          />
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="max-h-[72vh] min-h-[420px] flex-1 overflow-y-auto bg-zinc-50/50 p-4 sm:p-6 dark:bg-[#09090B]/60"
        >
          <div className="mx-auto max-w-3xl rounded-lg border border-zinc-200/80 bg-white p-5 shadow-xs sm:p-7 dark:border-zinc-800/80 dark:bg-[#111113]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3 dark:border-zinc-800/80">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  <span>High Risk</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  <span>Medium</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-500" />
                  <span>Review</span>
                </span>
              </div>
              <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                Click any highlight to open checklist questions
              </span>
            </div>

            <div className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-[1.75] text-zinc-800 dark:text-zinc-200">
              {segments.map((segment) => {
                if (!segment.isHighlight) {
                  return <span key={segment.id}>{segment.text}</span>;
                }
                const isActive =
                  activeMatchId !== null && segment.matchIds.includes(activeMatchId);
                return (
                  <mark
                    key={segment.id}
                    ref={(el) => {
                      if (el) {
                        for (const id of segment.matchIds) {
                          matchRefs.current.set(id, el);
                        }
                      } else {
                        for (const id of segment.matchIds) {
                          matchRefs.current.delete(id);
                        }
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    title={segment.titles.join(' • ')}
                    onClick={() => {
                      if (segment.primaryMatchId) {
                        onSelectMatch(segment.primaryMatchId);
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && segment.primaryMatchId) {
                        e.preventDefault();
                        onSelectMatch(segment.primaryMatchId);
                      }
                    }}
                    className={getMarkClass(segment.severity, isActive)}
                  >
                    {segment.text}
                  </mark>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
