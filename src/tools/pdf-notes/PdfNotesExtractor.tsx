import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { stageHandoffPayload } from '../../lib/transfer';
import {
  buildStudyMarkdown,
  downloadMarkdownOutline,
  exportStudySheetDocx,
} from './exporters';
import OutlineStage from './OutlineStage';
import {
  buildStudyDocument,
  buildStudyOutlineSections,
  selectSentenceIdsForDensity,
} from './scoringEngine';
import {
  DENSITY_LABELS,
  type CompressionDensity,
  type CustomTakeaway,
  type ExtractedStudyDocument,
} from './types';

type SentenceFilterMode = 'all' | 'selected' | 'definition' | 'numbered';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PdfNotesExtractor() {
  const [isPro, setIsPro] = useState(false);
  const [studyDoc, setStudyDoc] = useState<ExtractedStudyDocument | null>(null);
  const [density, setDensity] = useState<CompressionDensity>('balanced');
  const [manualOverrides, setManualOverrides] = useState<Map<string, boolean>>(
    () => new Map()
  );
  const [customTakeaways, setCustomTakeaways] = useState<CustomTakeaway[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageFilter, setPageFilter] = useState<number | 'all'>('all');
  const [signalFilter, setSignalFilter] = useState<SentenceFilterMode>('all');

  const [newTakeawayText, setNewTakeawayText] = useState('');
  const [newTakeawayPage, setNewTakeawayPage] = useState<string>('1');

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    const onProChange = () => {
      setIsPro(getProStatus().isPro);
    };
    window.addEventListener('pro-status-changed', onProChange);
    return () => {
      window.removeEventListener('pro-status-changed', onProChange);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const autoSelectedIds = useMemo(() => {
    if (!studyDoc) return new Set<string>();
    return selectSentenceIdsForDensity(studyDoc.sentences, density);
  }, [studyDoc, density]);

  const includedIds = useMemo(() => {
    const next = new Set(autoSelectedIds);
    for (const [id, include] of manualOverrides.entries()) {
      if (include) {
        next.add(id);
      } else {
        next.delete(id);
      }
    }
    return next;
  }, [autoSelectedIds, manualOverrides]);

  const outlineSections = useMemo(() => {
    if (!studyDoc) return [];
    return buildStudyOutlineSections(studyDoc.sentences, includedIds, customTakeaways);
  }, [studyDoc, includedIds, customTakeaways]);

  const extractableSentences = useMemo(() => {
    if (!studyDoc) return [];
    return studyDoc.sentences.filter((s) => !s.isHeading);
  }, [studyDoc]);

  const filteredSentences = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return extractableSentences.filter((sentence) => {
      if (pageFilter !== 'all' && sentence.pageNumber !== pageFilter) {
        return false;
      }
      if (signalFilter === 'selected' && !includedIds.has(sentence.id)) {
        return false;
      }
      if (signalFilter === 'definition' && !sentence.isDefinition) {
        return false;
      }
      if (signalFilter === 'numbered' && !sentence.isNumberedItem) {
        return false;
      }
      if (query) {
        const matchesText = sentence.text.toLowerCase().includes(query);
        const matchesSection = sentence.sectionHeading.toLowerCase().includes(query);
        if (!matchesText && !matchesSection) return false;
      }
      return true;
    });
  }, [extractableSentences, pageFilter, signalFilter, searchQuery, includedIds]);

  const selectedCount = useMemo(() => {
    return extractableSentences.filter((s) => includedIds.has(s.id)).length;
  }, [extractableSentences, includedIds]);

  function resetExtractionState(doc: ExtractedStudyDocument, status: string) {
    setStudyDoc(doc);
    setManualOverrides(new Map());
    setCustomTakeaways([]);
    setSearchQuery('');
    setPageFilter('all');
    setSignalFilter('all');
    setNewTakeawayText('');
    setNewTakeawayPage('1');
    setErrorMessage(null);
    setStatusMessage(status);
  }

  async function handlePdfFiles(files: File[]) {
    const file = files[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    if (!isPdf) {
      setErrorMessage(
        `Unsupported file "${file.name}". Please select or drop a .pdf lecture, paper, or textbook chapter.`
      );
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessing(true);

    try {
      const { extractPagesFromPdfFile } = await import('./pdfExtractor');
      const { pages } = await extractPagesFromPdfFile(file);
      const doc = buildStudyDocument(file.name, file.size, pages, false);
      if (doc.sentences.length === 0) {
        setErrorMessage(
          'No extractable sentences were found in this PDF. Try a text-based PDF document.'
        );
        return;
      }
      resetExtractionState(
        doc,
        `Extracted ${doc.sentences.length} sentences across ${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'} locally.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to read this PDF file locally.'
      );
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleLoadSampleLecture() {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessing(true);

    try {
      const [{ generateSampleLecturePdfBytes }, { extractPagesFromPdfBytes }] = await Promise.all([
        import('./sampleLecturePdf'),
        import('./pdfExtractor'),
      ]);
      const sample = await generateSampleLecturePdfBytes();
      const { pages } = await extractPagesFromPdfBytes(sample.bytes);
      const doc = buildStudyDocument(
        sample.fileName,
        sample.bytes.byteLength,
        pages,
        true
      );
      resetExtractionState(
        doc,
        `Generated and extracted ${doc.pageCount}-page sample lecture PDF locally via pdf-lib & pdfjs-dist.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to generate the sample lecture PDF.'
      );
    } finally {
      setIsProcessing(false);
    }
  }

  function handleDensityChange(nextDensity: CompressionDensity) {
    setDensity(nextDensity);
    setManualOverrides(new Map());
  }

  function handleToggleSentence(sentenceId: string) {
    const currentlyIncluded = includedIds.has(sentenceId);
    setManualOverrides((prev) => {
      const next = new Map(prev);
      const defaultState = autoSelectedIds.has(sentenceId);
      const desiredState = !currentlyIncluded;
      if (desiredState === defaultState) {
        next.delete(sentenceId);
      } else {
        next.set(sentenceId, desiredState);
      }
      return next;
    });
  }

  function handleExcludeSentenceFromStage(sentenceId: string) {
    setManualOverrides((prev) => {
      const next = new Map(prev);
      if (!autoSelectedIds.has(sentenceId)) {
        next.delete(sentenceId);
      } else {
        next.set(sentenceId, false);
      }
      return next;
    });
  }

  function handleAddTakeaway(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = newTakeawayText.trim();
    if (!cleaned || !studyDoc) return;

    const parsedPage =
      newTakeawayPage === 'none'
        ? null
        : Math.min(studyDoc.pageCount, Math.max(1, Number(newTakeawayPage) || 1));

    const matchingPageSection =
      parsedPage !== null
        ? studyDoc.sentences.find((s) => s.pageNumber === parsedPage)?.sectionHeading
        : undefined;

    const entry: CustomTakeaway = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      pageNumber: parsedPage,
      text: cleaned,
      sectionHeading: matchingPageSection || 'Custom Takeaways',
    };

    setCustomTakeaways((prev) => [...prev, entry]);
    setNewTakeawayText('');
    setStatusMessage('Added custom takeaway to your study outline.');
  }

  function handleRemoveCustomTakeaway(takeawayId: string) {
    setCustomTakeaways((prev) => prev.filter((item) => item.id !== takeawayId));
  }

  async function handleCopyMarkdown() {
    if (!studyDoc) return;
    const markdown = buildStudyMarkdown(studyDoc, outlineSections, density);
    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedMarkdown(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMarkdown(false);
      }, 2000);
    } catch {
      setErrorMessage('Clipboard access was denied. Use Download .md instead.');
    }
  }

  function handleDownloadMarkdown() {
    if (!studyDoc) return;
    downloadMarkdownOutline(studyDoc, outlineSections, density);
    setStatusMessage('Downloaded Markdown study outline (.md).');
  }

  function handlePrintCheatSheet() {
    if (!studyDoc) return;
    window.print();
  }

  async function handleSendToFlashcards() {
    if (!studyDoc) return;
    const cards: Array<{ front: string; back: string; tags?: string[] }> = [];
    for (const section of outlineSections) {
      for (const bullet of section.bullets) {
        const cleanText = bullet.text.trim();
        if (!cleanText) continue;
        const pageTag = bullet.pageNumber ? `p. ${bullet.pageNumber}` : `p. ${section.pageNumber}`;
        cards.push({
          front: `${section.sectionTitle} (${pageTag})`,
          back: cleanText,
          tags: [pageTag],
        });
      }
    }
    if (cards.length === 0) return;
    try {
      await stageHandoffPayload(
        'notes-to-flashcards',
        'flashcards',
        {
          deckTitle: `${studyDoc.title || 'Study Notes'} Deck`,
          cards: cards.slice(0, 60),
        },
        'pdf-notes'
      );
      window.location.href = '/tools/flashcards';
    } catch {
      setErrorMessage('Could not stage notes handoff to Flashcards.');
    }
  }

  async function handleExportDocx() {
    if (!studyDoc) return;
    if (!isPro) {
      openProModal();
      return;
    }

    setExportingDocx(true);
    setErrorMessage(null);
    try {
      await exportStudySheetDocx(studyDoc, outlineSections, density);
      setStatusMessage('Exported formatted .docx study sheet.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate .docx study sheet.'
      );
    } finally {
      setExportingDocx(false);
    }
  }

  function handleClearWorkspace() {
    setStudyDoc(null);
    setManualOverrides(new Map());
    setCustomTakeaways([]);
    setSearchQuery('');
    setPageFilter('all');
    setSignalFilter('all');
    setErrorMessage(null);
    setStatusMessage(null);
  }

  const pageOptions = useMemo(() => {
    if (!studyDoc) return [];
    return Array.from({ length: studyDoc.pageCount }, (_, idx) => idx + 1);
  }, [studyDoc]);

  return (
    <>
      <div className="no-print space-y-3">
        <DropOverlay
          onDropFiles={handlePdfFiles}
          acceptLabel="PDF files only • 100% local pdfjs-dist extraction"
          title="Drop a PDF to extract study notes"
          subtitle="Text stays on your device — zero bytes sent to any server"
          disabled={isProcessing}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) {
              void handlePdfFiles(files);
            }
            e.target.value = '';
          }}
        />

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">PDF Extraction Error</p>
                <p className="mt-0.5 leading-relaxed">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="rounded px-2 py-0.5 font-mono text-[11px] hover:bg-rose-500/15"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-4 py-2 text-xs text-zinc-700 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-300"
          >
            <span className="truncate">{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="shrink-0 font-mono text-[11px] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              Hide
            </button>
          </div>
        )}

        {isProcessing && (
          <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-xs font-medium text-zinc-800 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-200">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span>Extracting pages and running TF-ISF scoring locally in your browser...</span>
          </div>
        )}

        {!studyDoc ? (
          <EmptyWorkbench
            icon={<BookOpen className="h-5 w-5" />}
            title="Drop a lecture PDF, paper, or textbook chapter"
            description="Extracts text page-by-page locally with pdfjs-dist, ranks key definitions, headings, and numbered lists using TF-ISF scoring, and builds a 1-page study outline with [p. X] citations."
            primaryActionLabel={isProcessing ? 'Processing PDF...' : 'Select PDF File'}
            onPrimaryAction={() => fileInputRef.current?.click()}
            sampleActionLabel="Load Sample Lecture PDF"
            onLoadSample={() => void handleLoadSampleLecture()}
            accept="application/pdf,.pdf"
            multiple={false}
            onFilesSelected={(files) => void handlePdfFiles(files)}
            hint="Markdown (.md) & Print Cheat Sheet free • Formatted .docx export in Pro • 0B uploaded"
          />
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <aside
              aria-label="Study note controls and extracted sentences"
              className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-white lg:w-[400px] xl:w-[430px] dark:border-zinc-800/80 dark:bg-[#111113]"
            >
              <div className="border-b border-zinc-200/80 p-3.5 dark:border-zinc-800/80">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                        {studyDoc.fileName}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                      {studyDoc.pageCount} {studyDoc.pageCount === 1 ? 'page' : 'pages'} •{' '}
                      {extractableSentences.length} sentences •{' '}
                      {formatFileSize(studyDoc.fileSizeBytes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearWorkspace}
                    aria-label="Clear loaded PDF"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800/80 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleLoadSampleLecture()}
                    className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-50 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Sample PDF</span>
                  </button>
                </div>
              </div>

              <InspectorSection
                title="Compression Density"
                badge={`${selectedCount}/${extractableSentences.length}`}
                action={
                  manualOverrides.size > 0 ? (
                    <button
                      type="button"
                      onClick={() => setManualOverrides(new Map())}
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Reset ({manualOverrides.size})</span>
                    </button>
                  ) : null
                }
              >
                <div className="space-y-2">
                  <SegmentedControl
                    ariaLabel="Compression density"
                    value={density}
                    onChange={handleDensityChange}
                    className="w-full justify-between"
                    options={[
                      { value: 'concise', label: 'Concise 15%' },
                      { value: 'balanced', label: 'Balanced 30%' },
                      { value: 'detailed', label: 'Detailed 50%' },
                    ]}
                  />
                  <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Ranks sentences deterministically by TF-ISF relevance, headings, definition cues, numbered lists, and optimal length.
                  </p>
                </div>
              </InspectorSection>

              <InspectorSection title="Add Custom Takeaway" defaultOpen={false}>
                <form onSubmit={handleAddTakeaway} className="space-y-2">
                  <textarea
                    rows={2}
                    value={newTakeawayText}
                    onChange={(e) => setNewTakeawayText(e.target.value)}
                    placeholder="Add your own synthesis, exam reminder, or mnemonic..."
                    aria-label="Custom takeaway text"
                    className="w-full resize-none rounded-md border border-zinc-200/80 bg-white px-2.5 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Takeaway page reference"
                      value={newTakeawayPage}
                      onChange={(e) => setNewTakeawayPage(e.target.value)}
                      className="h-8 rounded-md border border-zinc-200/80 bg-white px-2 font-mono text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-200"
                    >
                      {pageOptions.map((pageNum) => (
                        <option key={pageNum} value={String(pageNum)}>
                          Page {pageNum}
                        </option>
                      ))}
                      <option value="none">General</option>
                    </select>

                    <button
                      type="submit"
                      disabled={!newTakeawayText.trim()}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Takeaway</span>
                    </button>
                  </div>
                </form>
              </InspectorSection>

              <InspectorSection
                title="Extracted Sentences"
                badge={`${filteredSentences.length} shown`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search sentences or sections..."
                        aria-label="Search extracted sentences"
                        className="h-8 w-full rounded-md border border-zinc-200/80 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>

                    <select
                      aria-label="Filter by page"
                      value={pageFilter === 'all' ? 'all' : String(pageFilter)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPageFilter(val === 'all' ? 'all' : Number(val));
                      }}
                      className="h-8 rounded-md border border-zinc-200/80 bg-white px-2 font-mono text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-200"
                    >
                      <option value="all">All pages</option>
                      {pageOptions.map((pageNum) => (
                        <option key={pageNum} value={String(pageNum)}>
                          p. {pageNum}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'selected', label: 'Included' },
                        { id: 'definition', label: 'Definitions' },
                        { id: 'numbered', label: 'Lists' },
                      ] as const
                    ).map((tab) => {
                      const active = signalFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSignalFilter(tab.id)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                              : 'border border-zinc-200/80 bg-zinc-50 text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
                    {filteredSentences.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-zinc-200/80 px-3 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                        No extracted sentences match the current search or page filter.
                      </p>
                    ) : (
                      filteredSentences.map((sentence) => {
                        const included = includedIds.has(sentence.id);
                        return (
                          <button
                            key={sentence.id}
                            type="button"
                            onClick={() => handleToggleSentence(sentence.id)}
                            aria-pressed={included}
                            className={`flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                              included
                                ? 'border-indigo-500/40 bg-indigo-500/5 dark:border-indigo-500/35 dark:bg-indigo-500/10'
                                : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-[#09090B] dark:hover:border-zinc-700'
                            }`}
                          >
                            <span
                              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                included
                                  ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                                  : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-[#111113]'
                              }`}
                            >
                              {included && <Check className="h-2.5 w-2.5" />}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1 py-0.2 font-mono text-[10px] font-medium tabular-readout text-indigo-600 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-indigo-400">
                                  [p. {sentence.pageNumber}]
                                </span>
                                {sentence.isDefinition && (
                                  <span className="rounded bg-zinc-950 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-white dark:bg-zinc-200 dark:text-zinc-950">
                                    Def
                                  </span>
                                )}
                                {sentence.isNumberedItem && (
                                  <span className="rounded border border-zinc-200/80 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                                    List
                                  </span>
                                )}
                                <span className="ml-auto font-mono text-[10px] tabular-readout text-zinc-400 dark:text-zinc-500">
                                  {sentence.score} pts
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                                {sentence.text}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </InspectorSection>
            </aside>

            <OutlineStage
              studyDoc={studyDoc}
              sections={outlineSections}
              density={density}
              selectedCount={selectedCount}
              customCount={customTakeaways.length}
              isPro={isPro}
              copiedMarkdown={copiedMarkdown}
              exportingDocx={exportingDocx}
              onCopyMarkdown={() => void handleCopyMarkdown()}
              onDownloadMarkdown={handleDownloadMarkdown}
              onPrintCheatSheet={handlePrintCheatSheet}
              onExportDocx={() => void handleExportDocx()}
              onSendToFlashcards={() => void handleSendToFlashcards()}
              onRemoveExtractedBullet={handleExcludeSentenceFromStage}
              onRemoveCustomTakeaway={handleRemoveCustomTakeaway}
            />
          </div>
        )}
      </div>

      {studyDoc && (
        <section className="hidden print:block print-only-container text-black">
          <div className="border-b border-zinc-300 pb-2.5">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="text-lg font-bold tracking-tight">{studyDoc.title}</h1>
              <span className="font-mono text-[10px] text-zinc-600">
                {DENSITY_LABELS[density]} • {studyDoc.pageCount}{' '}
                {studyDoc.pageCount === 1 ? 'page' : 'pages'} • LocalKit
              </span>
            </div>
            {studyDoc.topTerms.length > 0 && (
              <p className="mt-1 text-[11px] text-zinc-700">
                <span className="font-semibold">Key Concepts:</span>{' '}
                {studyDoc.topTerms.join(' • ')}
              </p>
            )}
          </div>

          <div className="mt-3 space-y-3">
            {outlineSections.map((section) => (
              <div key={section.key} className="avoid-break">
                <div className="flex items-baseline justify-between border-b border-zinc-200 pb-0.5">
                  <h2 className="text-xs font-bold uppercase tracking-wide">
                    {section.sectionTitle}
                  </h2>
                  <span className="font-mono text-[10px] text-zinc-600">
                    [p. {section.pageNumber}]
                  </span>
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-snug text-zinc-900">
                  {section.bullets.map((bullet) => (
                    <li key={bullet.id}>
                      {bullet.kind === 'custom' && (
                        <span className="font-semibold">[Takeaway] </span>
                      )}
                      {bullet.text}{' '}
                      <span className="font-mono text-[10px] text-zinc-600">
                        {bullet.pageNumber !== null ? `[p. ${bullet.pageNumber}]` : '[Custom]'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
