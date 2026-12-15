import { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  BookMarked,
  Check,
  Code2,
  Copy,
  Download,
  FileDown,
  Loader2,
  Lock,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EmptyWorkbench, SegmentedControl } from '../../components/ui/StudioControls';
import { buildBibtexFile } from './bibtex';
import { formatCitation, segmentsToHtml, sortSources } from './formatter';
import {
  CITATION_STYLE_OPTIONS,
  SORT_ORDER_OPTIONS,
  SOURCE_TYPE_OPTIONS,
  type CitationSegment,
  type CitationSource,
  type CitationStyle,
  type SortOrder,
  type SourceType,
} from './types';

interface BibliographyStageProps {
  sources: CitationSource[];
  hydrated: boolean;
  style: CitationStyle;
  sortOrder: SortOrder;
  isPro: boolean;
  isExportingDocx: boolean;
  editingId: string | null;
  onStyleChange: (style: CitationStyle) => void;
  onSortOrderChange: (sortOrder: SortOrder) => void;
  onLoadSample: () => void;
  onEditSource: (source: CitationSource) => void;
  onDeleteSource: (id: string) => void;
  onClearAll: () => void;
  onDownloadBibtex: (sources: CitationSource[]) => void;
  onExportDocx: (sources: CitationSource[]) => void;
  onFocusTitleInput: () => void;
}

function renderSegments(segments: CitationSegment[]) {
  return segments.map((seg, index) =>
    seg.italic ? (
      <em key={index} className="italic">
        {seg.text}
      </em>
    ) : (
      <span key={index}>{seg.text}</span>
    )
  );
}

function getSourceTypeBadge(type: SourceType): string {
  return SOURCE_TYPE_OPTIONS.find((item) => item.value === type)?.shortLabel ?? type;
}

async function copyRichAndPlain(html: string, plain: string): Promise<boolean> {
  try {
    if (
      typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function'
    ) {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return true;
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(plain);
      return true;
    }
  } catch {
    try {
      await navigator.clipboard.writeText(plain);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export default function BibliographyStage({
  sources,
  hydrated,
  style,
  sortOrder,
  isPro,
  isExportingDocx,
  editingId,
  onStyleChange,
  onSortOrderChange,
  onLoadSample,
  onEditSource,
  onDeleteSource,
  onClearAll,
  onDownloadBibtex,
  onExportDocx,
  onFocusTitleInput,
}: BibliographyStageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showBibtexPreview, setShowBibtexPreview] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const sortedSources = useMemo(
    () => sortSources(sources, style, sortOrder),
    [sources, style, sortOrder]
  );

  const filteredSources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedSources.filter((source) => {
      if (typeFilter !== 'all' && source.sourceType !== typeFilter) return false;
      if (!query) return true;
      const authorMatch = source.authors.some(
        (a) =>
          a.firstName.toLowerCase().includes(query) ||
          a.lastName.toLowerCase().includes(query)
      );
      return (
        authorMatch ||
        source.title.toLowerCase().includes(query) ||
        source.container.toLowerCase().includes(query) ||
        source.year.toLowerCase().includes(query) ||
        source.publisher.toLowerCase().includes(query)
      );
    });
  }, [sortedSources, searchQuery, typeFilter]);

  const styleMeta = useMemo(
    () =>
      CITATION_STYLE_OPTIONS.find((item) => item.value === style) ??
      CITATION_STYLE_OPTIONS[0],
    [style]
  );

  const bibtexPreview = useMemo(
    () => (showBibtexPreview && filteredSources.length > 0 ? buildBibtexFile(filteredSources) : ''),
    [showBibtexPreview, filteredSources]
  );

  function markCopied(key: string) {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  async function handleCopyEntry(id: string, segments: CitationSegment[], plain: string) {
    const ok = await copyRichAndPlain(segmentsToHtml(segments), plain);
    if (ok) markCopied(`entry-${id}`);
  }

  async function handleCopyInText(id: string, segments: CitationSegment[], plain: string) {
    const ok = await copyRichAndPlain(segmentsToHtml(segments), plain);
    if (ok) markCopied(`intext-${id}`);
  }

  async function handleCopyAllBibliography() {
    if (filteredSources.length === 0) return;
    const formattedList = filteredSources.map((s) => formatCitation(s, style));
    const plain = formattedList.map((f) => f.plainBibliography).join('\n\n');
    const html = `<div>${formattedList
      .map((f) => `<p style="padding-left:36pt;text-indent:-36pt;margin:0 0 12pt 0;">${segmentsToHtml(f.bibliography)}</p>`)
      .join('')}</div>`;
    const ok = await copyRichAndPlain(html, plain);
    if (ok) markCopied('all-bib');
  }

  async function handleCopyBibtexText() {
    if (!bibtexPreview) return;
    try {
      await navigator.clipboard.writeText(bibtexPreview);
      markCopied('all-bibtex');
    } catch {}
  }

  return (
    <section className="min-w-0 space-y-3">
      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3 shadow-xs">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              options={CITATION_STYLE_OPTIONS.map((opt) => ({
                value: opt.value,
                label: opt.label,
              }))}
              value={style}
              onChange={onStyleChange}
              ariaLabel="Citation style"
            />

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 h-8">
              <ArrowDownAZ className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
              <select
                aria-label="Sort bibliography"
                value={sortOrder}
                onChange={(e) => onSortOrderChange(e.target.value as SortOrder)}
                className="bg-transparent text-xs font-medium text-zinc-800 dark:text-zinc-200 outline-none"
              >
                {SORT_ORDER_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-zinc-950 dark:bg-[#111113] dark:text-zinc-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Bibliography
            </button>

            <button
              type="button"
              disabled={filteredSources.length === 0}
              onClick={handleCopyAllBibliography}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {copiedKey === 'all-bib' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'all-bib' ? 'Copied All' : 'Copy All'}
            </button>

            <button
              type="button"
              disabled={filteredSources.length === 0}
              onClick={() => onDownloadBibtex(filteredSources)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              BibTeX (.bib)
            </button>

            <button
              type="button"
              disabled={filteredSources.length === 0 || isExportingDocx}
              onClick={() => onExportDocx(filteredSources)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isExportingDocx ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPro ? (
                <FileDown className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>Export .docx</span>
              {!isPro && (
                <span className="rounded bg-white/15 px-1 py-0.2 font-mono text-[10px]">
                  PRO
                </span>
              )}
            </button>
          </div>
        </div>

        {sources.length > 0 && (
          <div className="mt-3 flex flex-col gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by author, title, journal..."
                  aria-label="Filter bibliography"
                  className="h-7 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] pl-8 pr-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
                />
              </div>

              <select
                aria-label="Filter by source type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | SourceType)}
                className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:border-zinc-500"
              >
                <option value="all">All Types ({sources.length})</option>
                {SOURCE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBibtexPreview((prev) => !prev)}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[11px] transition-colors ${
                  showBibtexPreview
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <Code2 className="h-3 w-3" />
                {showBibtexPreview ? 'Hide BibTeX' : 'Preview BibTeX'}
              </button>

              {confirmClear ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearAll();
                    }}
                    className="inline-flex h-7 items-center rounded-md bg-rose-600 px-2 text-[11px] font-medium text-white hover:bg-rose-700"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="inline-flex h-7 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] text-zinc-600 dark:text-zinc-400"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] text-zinc-500 hover:border-rose-300 hover:text-rose-600 dark:text-zinc-400 dark:hover:border-rose-900 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear All
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!hydrated ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8 text-xs text-zinc-500 dark:text-zinc-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading saved citations from IndexedDB...
        </div>
      ) : sources.length === 0 ? (
        <EmptyWorkbench
          icon={<BookMarked className="h-5 w-5" />}
          title="Your bibliography is empty"
          description="Add a journal article, book, website, conference paper, or lecture on the left—or load a 5-source academic sample to preview APA 7th, MLA 9th, Harvard, and Chicago formatting."
          primaryActionLabel="Add First Source"
          onPrimaryAction={onFocusTitleInput}
          sampleActionLabel="Load Sample Bibliography"
          onLoadSample={onLoadSample}
          hint="Stored locally in IndexedDB • BibTeX (.bib) Free • Formatted .docx (Pro)"
        />
      ) : filteredSources.length === 0 ? (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-10 text-center">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            No matching citations
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Try clearing your search query or switching the source type filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTypeFilter('all');
            }}
            className="mt-4 inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-5 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                {styleMeta.heading}
              </h2>
              <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                {filteredSources.length} {filteredSources.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {styleMeta.label} • Hanging Indent Preview
            </span>
          </div>

          <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredSources.map((source) => {
              const formatted = formatCitation(source, style);
              const isBeingEdited = editingId === source.id;
              const entryCopied = copiedKey === `entry-${source.id}`;
              const inTextCopied = copiedKey === `intext-${source.id}`;

              return (
                <li
                  key={source.id}
                  className={`p-4 sm:px-5 transition-colors ${
                    isBeingEdited
                      ? 'bg-indigo-50/50 dark:bg-indigo-950/20'
                      : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40'
                  }`}
                >
                  <p className="text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 sm:pl-7 sm:-indent-7 break-words">
                    {renderSegments(formatted.bibliography)}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                        {getSourceTypeBadge(source.sourceType)}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyInText(source.id, formatted.inText, formatted.plainInText)
                        }
                        title="Copy in-text citation"
                        className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 font-mono text-[11px] text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                      >
                        {inTextCopied ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3 text-zinc-400" />
                        )}
                        <span>{renderSegments(formatted.inText)}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyEntry(
                            source.id,
                            formatted.bibliography,
                            formatted.plainBibliography
                          )
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                      >
                        {entryCopied ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{entryCopied ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditSource(source)}
                        aria-label={`Edit ${source.title || 'source'}`}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                      >
                        <Pencil className="h-3 w-3" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSource(source.id)}
                        aria-label={`Delete ${source.title || 'source'}`}
                        className="inline-flex h-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:text-zinc-400 dark:hover:border-rose-900/70 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showBibtexPreview && filteredSources.length > 0 && (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-950 text-zinc-100 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              BibTeX Output ({filteredSources.length} entries)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyBibtexText}
                className="inline-flex h-7 items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 text-[11px] font-medium text-zinc-200 hover:border-zinc-700 hover:text-white"
              >
                {copiedKey === 'all-bibtex' ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedKey === 'all-bibtex' ? 'Copied .bib' : 'Copy BibTeX'}
              </button>
              <button
                type="button"
                onClick={() => onDownloadBibtex(filteredSources)}
                className="inline-flex h-7 items-center gap-1 rounded bg-white px-2 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200"
              >
                <Download className="h-3 w-3" />
                Download .bib
              </button>
            </div>
          </div>
          <pre className="max-h-72 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
            <code>{bibtexPreview}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
