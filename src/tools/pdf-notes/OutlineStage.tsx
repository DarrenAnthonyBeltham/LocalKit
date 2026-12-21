import {
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DENSITY_LABELS,
  type CompressionDensity,
  type ExtractedStudyDocument,
  type StudyOutlineSection,
} from './types';

interface OutlineStageProps {
  studyDoc: ExtractedStudyDocument;
  sections: readonly StudyOutlineSection[];
  density: CompressionDensity;
  selectedCount: number;
  customCount: number;
  isPro: boolean;
  copiedMarkdown: boolean;
  exportingDocx: boolean;
  onCopyMarkdown: () => void;
  onDownloadMarkdown: () => void;
  onPrintCheatSheet: () => void;
  onExportDocx: () => void;
  onSendToFlashcards: () => void;
  onRemoveExtractedBullet: (sentenceId: string) => void;
  onRemoveCustomTakeaway: (takeawayId: string) => void;
}

export default function OutlineStage({
  studyDoc,
  sections,
  density,
  selectedCount,
  customCount,
  isPro,
  copiedMarkdown,
  exportingDocx,
  onCopyMarkdown,
  onDownloadMarkdown,
  onPrintCheatSheet,
  onExportDocx,
  onSendToFlashcards,
  onRemoveExtractedBullet,
  onRemoveCustomTakeaway,
}: OutlineStageProps) {
  const totalBullets = sections.reduce((sum, s) => sum + s.bullets.length, 0);

  return (
    <section
      aria-label="Live 1-page study outline"
      className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111113]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-2.5 dark:border-zinc-800/80">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
            1-Page Study Outline
          </span>
          <span className="shrink-0 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400">
            {totalBullets} {totalBullets === 1 ? 'note' : 'notes'}
          </span>
          <span className="hidden shrink-0 font-mono text-[11px] tabular-readout text-zinc-500 sm:inline dark:text-zinc-400">
            {selectedCount} extracted{customCount > 0 ? ` + ${customCount} custom` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyMarkdown}
            disabled={totalBullets === 0}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            {copiedMarkdown ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedMarkdown ? 'Copied' : 'Copy .md'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadMarkdown}
            disabled={totalBullets === 0}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .md</span>
          </button>

          <button
            type="button"
            onClick={onPrintCheatSheet}
            disabled={totalBullets === 0}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Sheet</span>
          </button>

          <button
            type="button"
            onClick={onSendToFlashcards}
            disabled={totalBullets === 0}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <span>Send to Flashcards</span>
          </button>

          <button
            type="button"
            onClick={onExportDocx}
            disabled={totalBullets === 0 || exportingDocx}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isPro ? (
              <Download className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>{exportingDocx ? 'Exporting...' : 'Export .docx'}</span>
          </button>
        </div>
      </div>

      <div className="workbench-canvas max-h-[78vh] min-h-[480px] flex-1 overflow-y-auto p-4 sm:p-6">
        <article className="mx-auto max-w-3xl rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs sm:p-7 dark:border-zinc-800/80 dark:bg-[#111113]">
          <header className="border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                  Study Cheat Sheet • {DENSITY_LABELS[density]}
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
                  {studyDoc.title}
                </h2>
              </div>
              <span className="rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400">
                {studyDoc.pageCount} {studyDoc.pageCount === 1 ? 'page' : 'pages'} • {studyDoc.totalWords.toLocaleString()} words
              </span>
            </div>

            {studyDoc.topTerms.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Key terms:
                </span>
                {studyDoc.topTerms.map((term) => (
                  <span
                    key={term}
                    className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-300"
                  >
                    {term}
                  </span>
                ))}
              </div>
            )}
          </header>

          {sections.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No sentences selected for this outline yet
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Switch compression density or click extracted sentences in the left panel to include them.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {sections.map((section) => (
                <section key={section.key} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 border-b border-zinc-200/70 pb-1.5 dark:border-zinc-800/70">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                      {section.sectionTitle}
                    </h3>
                    <span className="shrink-0 font-mono text-[10px] font-medium tabular-readout text-indigo-600 dark:text-indigo-400">
                      [p. {section.pageNumber}]
                    </span>
                  </div>

                  <ul className="space-y-2">
                    {section.bullets.map((bullet) => {
                      const isDef = bullet.signals.includes('definition');
                      const isList = bullet.signals.includes('numbered');
                      return (
                        <li
                          key={bullet.id}
                          className="group flex items-start justify-between gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2 text-[13px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                            <span
                              className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                                bullet.kind === 'custom'
                                  ? 'bg-indigo-600 dark:bg-indigo-400'
                                  : isDef
                                    ? 'bg-zinc-950 dark:bg-white'
                                    : 'bg-zinc-400 dark:bg-zinc-500'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              {bullet.kind === 'custom' && (
                                <span className="mr-1.5 inline-flex rounded border border-indigo-500/30 bg-indigo-500/10 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                  Takeaway
                                </span>
                              )}
                              {isDef && (
                                <span className="mr-1.5 inline-flex rounded border border-zinc-300 bg-zinc-100 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                  Def
                                </span>
                              )}
                              {!isDef && isList && (
                                <span className="mr-1.5 inline-flex rounded border border-zinc-200/80 bg-zinc-50 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400">
                                  List
                                </span>
                              )}
                              <span>{bullet.text}</span>{' '}
                              <span className="font-mono text-[11px] font-medium tabular-readout text-indigo-600 dark:text-indigo-400">
                                {bullet.pageNumber !== null ? `[p. ${bullet.pageNumber}]` : '[Custom]'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={
                              bullet.kind === 'custom'
                                ? 'Delete custom takeaway'
                                : 'Exclude sentence from outline'
                            }
                            onClick={() => {
                              if (bullet.kind === 'custom') {
                                onRemoveCustomTakeaway(bullet.id);
                              } else {
                                onRemoveExtractedBullet(bullet.id);
                              }
                            }}
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-400 opacity-70 transition-all hover:bg-zinc-200/70 hover:text-zinc-900 group-hover:opacity-100 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                          >
                            {bullet.kind === 'custom' ? (
                              <Trash2 className="h-3 w-3" />
                            ) : (
                              <X className="h-3 w-3" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
