import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Archive,
  CheckSquare,
  Download,
  FileOutput,
  FilePlus2,
  FileText,
  Gauge,
  Image as ImageIcon,
  Layers,
  Lock,
  PenTool,
  Redo2,
  RotateCw,
  ScanLine,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { subscribeLaunchFiles } from '../../lib/launch-queue';
import { consumeTransferFiles } from '../../lib/transfer';
import PageCard from './PageCard';
import PdfCompressPanel from './PdfCompressPanel';
import PdfScanPanel from './PdfScanPanel';
import PdfSignPanel from './PdfSignPanel';
import {
  buildMergedPdfBytes,
  buildPngZipBytes,
  buildSplitZipBytes,
  downloadBlob,
  parseSplitRange,
} from './pdfExporter';
import {
  classifyInputFile,
  convertImageFileToA4PdfBytes,
  createSampleThreePagePdf,
} from './pdfImporter';
import { releaseAllPdfDocuments, releasePdfDocument } from './pdfThumbnails';
import type {
  PageEntry,
  PageNumberFormat,
  PdfMetadata,
  SourcePdf,
  WatermarkMode,
  WatermarkSettings,
  WorkbenchMode,
} from './types';

interface PageHistory {
  past: PageEntry[][];
  present: PageEntry[];
  future: PageEntry[][];
}

type BusyAction =
  | 'idle'
  | 'import'
  | 'sample'
  | 'merge'
  | 'split'
  | 'extract'
  | 'zip'
  | 'png-zip';

const MAX_HISTORY_STEPS = 50;
const ACCEPTED_FILE_TYPES =
  'application/pdf,.pdf,image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif';

const WORKBENCH_MODES: readonly {
  id: WorkbenchMode;
  label: string;
  icon: typeof Layers;
}[] = [
  { id: 'organize', label: 'Organize & Merge', icon: Layers },
  { id: 'compress', label: 'Compress to Size', icon: Gauge },
  { id: 'sign', label: 'Sign & Fill', icon: PenTool },
  { id: 'scan', label: 'Scan Cleanup', icon: ScanLine },
];

const PAGE_NUMBER_OPTIONS: readonly { value: PageNumberFormat; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'x-of-n', label: '1 / N' },
  { value: 'page-x', label: 'Page 1' },
];

const WATERMARK_MODE_OPTIONS: readonly { value: WatermarkMode; label: string }[] = [
  { value: 'diagonal', label: 'Diagonal Center' },
  { value: 'tiled', label: 'Tiled Grid' },
];

function collectReferencedSourceIds(history: PageHistory): Set<string> {
  const ids = new Set<string>();
  for (const snapshot of history.past) {
    for (const page of snapshot) {
      ids.add(page.sourceId);
    }
  }
  for (const page of history.present) {
    ids.add(page.sourceId);
  }
  for (const snapshot of history.future) {
    for (const page of snapshot) {
      ids.add(page.sourceId);
    }
  }
  return ids;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export default function PdfMerger() {
  const [mode, setMode] = useState<WorkbenchMode>('organize');
  const [isPro, setIsPro] = useState(false);
  const [sources, setSources] = useState<SourcePdf[]>([]);
  const [history, setHistory] = useState<PageHistory>({
    past: [],
    present: [],
    future: [],
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [watermark, setWatermark] = useState<WatermarkSettings>({
    text: '',
    mode: 'diagonal',
    opacity: 0.25,
    fontSize: 36,
  });
  const [pageNumberFormat, setPageNumberFormat] = useState<PageNumberFormat>('none');
  const [metadata, setMetadata] = useState<PdfMetadata>({
    title: '',
    author: '',
    subject: '',
  });
  const [splitRange, setSplitRange] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState<BusyAction>('idle');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSelectedIndexRef = useRef<number | null>(null);
  const handleFilesRef = useRef<(fileList: FileList | File[] | null) => Promise<void>>(
    async () => {}
  );

  const pages = history.present;
  const busy = busyAction !== 'idle';
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const sourceMap = useMemo(() => {
    const map = new Map<string, SourcePdf>();
    for (const src of sources) {
      map.set(src.id, src);
    }
    return map;
  }, [sources]);

  const activeSourceCount = useMemo(() => {
    const activeIds = new Set<string>();
    for (const page of pages) {
      activeIds.add(page.sourceId);
    }
    return activeIds.size;
  }, [pages]);

  const syncSourcesToHistory = useCallback((nextHistory: PageHistory) => {
    const referenced = collectReferencedSourceIds(nextHistory);
    setSources((prev) => {
      const removed: string[] = [];
      const kept = prev.filter((src) => {
        if (referenced.has(src.id)) {
          return true;
        }
        removed.push(src.id);
        return false;
      });
      if (removed.length > 0) {
        for (const id of removed) {
          void releasePdfDocument(id);
        }
        return kept;
      }
      return prev;
    });
  }, []);

  const commitPageMutation = useCallback(
    (updater: (current: PageEntry[]) => PageEntry[]) => {
      setHistory((prev) => {
        const nextPresent = updater(prev.present);
        if (nextPresent === prev.present) {
          return prev;
        }
        const nextPast = [...prev.past, prev.present].slice(-MAX_HISTORY_STEPS);
        const nextHistory: PageHistory = {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
        const validIds = new Set(nextPresent.map((item) => item.id));
        setSelectedIds((prevSelected) => {
          let changed = false;
          const pruned = new Set<string>();
          for (const id of prevSelected) {
            if (validIds.has(id)) {
              pruned.add(id);
            } else {
              changed = true;
            }
          }
          return changed ? pruned : prevSelected;
        });
        syncSourcesToHistory(nextHistory);
        return nextHistory;
      });
    },
    [syncSourcesToHistory]
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previousPages = prev.past[prev.past.length - 1];
      const nextPast = prev.past.slice(0, -1);
      const nextFuture = [prev.present, ...prev.future].slice(0, MAX_HISTORY_STEPS);
      const validIds = new Set(previousPages.map((item) => item.id));
      setSelectedIds((prevSelected) => {
        const pruned = new Set<string>();
        for (const id of prevSelected) {
          if (validIds.has(id)) pruned.add(id);
        }
        return pruned;
      });
      lastSelectedIndexRef.current = null;
      return {
        past: nextPast,
        present: previousPages,
        future: nextFuture,
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const nextPages = prev.future[0];
      const nextFuture = prev.future.slice(1);
      const nextPast = [...prev.past, prev.present].slice(-MAX_HISTORY_STEPS);
      const validIds = new Set(nextPages.map((item) => item.id));
      setSelectedIds((prevSelected) => {
        const pruned = new Set<string>();
        for (const id of prevSelected) {
          if (validIds.has(id)) pruned.add(id);
        }
        return pruned;
      });
      lastSelectedIndexRef.current = null;
      return {
        past: nextPast,
        present: nextPages,
        future: nextFuture,
      };
    });
  }, []);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    const handler = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handler);
    void consumeTransferFiles('pdf-merger')
      .then((staged) => {
        if (staged.length > 0) {
          void handleFilesRef.current(staged);
        }
      })
      .catch(() => {});
    const unsubscribeLaunch = subscribeLaunchFiles((files) => {
      void handleFilesRef.current(files);
    });
    return () => {
      unsubscribeLaunch();
      window.removeEventListener('pro-status-changed', handler);
    };
  }, []);

  useEffect(() => {
    return () => {
      void releaseAllPdfDocuments();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (mode !== 'organize') return;
      if (isEditableElement(event.target)) return;
      const isMod = event.metaKey || event.ctrlKey;
      const lowerKey = event.key.toLowerCase();

      if (isMod && !event.altKey && lowerKey === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (isMod && !event.altKey && !event.shiftKey && lowerKey === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (event.key === 'Escape') {
        setSelectedIds((prev) => (prev.size > 0 ? new Set() : prev));
        lastSelectedIndexRef.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, mode]);

  async function handleFiles(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    setError('');

    const allFiles = Array.isArray(fileList) ? fileList : Array.from(fileList);
    const supported: { file: File; kind: 'pdf' | 'image' }[] = [];
    const skippedFiles: File[] = [];

    for (const file of allFiles) {
      const kind = classifyInputFile(file);
      if (kind) {
        supported.push({ file, kind });
      } else {
        skippedFiles.push(file);
      }
    }

    if (supported.length === 0) {
      setError('Only PDF (.pdf) and image (.jpg, .jpeg, .png) files are supported.');
      return;
    }

    if (!isPro && activeSourceCount + supported.length > 3) {
      openProModal();
      return;
    }

    setBusyAction('import');
    const newSources: SourcePdf[] = [];
    const newPages: PageEntry[] = [];
    const failedNames: string[] = [];

    try {
      for (const item of supported) {
        try {
          const sourceId = crypto.randomUUID();
          if (item.kind === 'pdf') {
            const bytes = new Uint8Array(await item.file.arrayBuffer());
            const doc = await PDFDocument.load(bytes);
            newSources.push({
              id: sourceId,
              name: item.file.name,
              bytes,
              kind: 'pdf',
            });
            const count = doc.getPageCount();
            for (let i = 0; i < count; i++) {
              newPages.push({
                id: crypto.randomUUID(),
                sourceId,
                sourceName: item.file.name,
                pageIndex: i,
                rotation: 0,
                kind: 'pdf',
              });
            }
          } else {
            const pdfBytes = await convertImageFileToA4PdfBytes(item.file);
            newSources.push({
              id: sourceId,
              name: item.file.name,
              bytes: pdfBytes,
              kind: 'image',
            });
            newPages.push({
              id: crypto.randomUUID(),
              sourceId,
              sourceName: item.file.name,
              pageIndex: 0,
              rotation: 0,
              kind: 'image',
            });
          }
        } catch {
          failedNames.push(item.file.name);
        }
      }

      const errorParts: string[] = [];
      if (skippedFiles.length > 0) {
        errorParts.push(
          `Skipped unsupported file(s): ${skippedFiles.map((f) => f.name).join(', ')}.`
        );
      }
      if (failedNames.length > 0) {
        errorParts.push(
          `Could not read ${failedNames.map((n) => `"${n}"`).join(', ')}. Encrypted or corrupted files are unsupported.`
        );
      }
      if (errorParts.length > 0) {
        setError(errorParts.join(' '));
      }

      if (newSources.length > 0) {
        setSources((prev) => [...prev, ...newSources]);
        commitPageMutation((prev) => [...prev, ...newPages]);
      }
    } finally {
      setBusyAction('idle');
    }
  }

  handleFilesRef.current = handleFiles;

  async function handleLoadSample() {
    if (busy) return;
    if (!isPro && activeSourceCount + 1 > 3) {
      openProModal();
      return;
    }
    setError('');
    setBusyAction('sample');
    try {
      const sampleFile = await createSampleThreePagePdf();
      setBusyAction('idle');
      await handleFiles([sampleFile]);
    } catch {
      setError('Could not generate the sample PDF locally.');
      setBusyAction('idle');
    }
  }

  function movePage(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= pages.length) return;
    commitPageMutation((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }

  function reorderPage(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    commitPageMutation((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }

  function rotatePage(id: string) {
    commitPageMutation((prev) =>
      prev.map((page) =>
        page.id === id ? { ...page, rotation: (page.rotation + 90) % 360 } : page
      )
    );
  }

  function removePage(id: string) {
    commitPageMutation((prev) => prev.filter((page) => page.id !== id));
    lastSelectedIndexRef.current = null;
  }

  function toggleSelectPage(id: string, index: number, shiftKey: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const anchor = lastSelectedIndexRef.current;
      if (shiftKey && anchor !== null && anchor >= 0 && anchor < pages.length) {
        const start = Math.min(anchor, index);
        const end = Math.max(anchor, index);
        for (let i = start; i <= end; i++) {
          const item = pages[i];
          if (item) {
            next.add(item.id);
          }
        }
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    lastSelectedIndexRef.current = index;
  }

  function selectAllPages() {
    setSelectedIds(new Set(pages.map((page) => page.id)));
    lastSelectedIndexRef.current = pages.length > 0 ? pages.length - 1 : null;
  }

  function clearSelection() {
    setSelectedIds(new Set());
    lastSelectedIndexRef.current = null;
  }

  function handleBulkRotate() {
    if (selectedIds.size === 0) return;
    const targets = new Set(selectedIds);
    commitPageMutation((prev) =>
      prev.map((page) =>
        targets.has(page.id) ? { ...page, rotation: (page.rotation + 90) % 360 } : page
      )
    );
  }

  function handleBulkDelete() {
    if (selectedIds.size === 0) return;
    const targets = new Set(selectedIds);
    commitPageMutation((prev) => prev.filter((page) => !targets.has(page.id)));
    setSelectedIds(new Set());
    lastSelectedIndexRef.current = null;
  }

  async function handleExtractSelectedPdf() {
    const selectedPages = pages.filter((page) => selectedIds.has(page.id));
    if (selectedPages.length === 0) return;
    setError('');
    setBusyAction('extract');
    try {
      const pdfBytes = await buildMergedPdfBytes(sources, selectedPages, {
        watermark,
        pageNumberFormat,
        metadata,
        isPro,
      });
      downloadBlob(pdfBytes, 'application/pdf', 'extracted-pages.pdf');
    } catch {
      setError('Failed to extract selected pages. Please try again.');
    } finally {
      setBusyAction('idle');
    }
  }

  function clearAll() {
    setHistory({ past: [], present: [], future: [] });
    setSources([]);
    setSelectedIds(new Set());
    lastSelectedIndexRef.current = null;
    setError('');
    setSplitRange('');
    void releaseAllPdfDocuments();
  }

  function handlePageNumberSelect(nextFormat: PageNumberFormat) {
    if (nextFormat !== 'none' && !isPro) {
      openProModal();
      return;
    }
    setPageNumberFormat(nextFormat);
  }

  async function handleMergedDownload() {
    if (pages.length === 0) return;
    setError('');
    setBusyAction('merge');
    try {
      const pdfBytes = await buildMergedPdfBytes(sources, pages, {
        watermark,
        pageNumberFormat,
        metadata,
        isPro,
      });
      downloadBlob(pdfBytes, 'application/pdf', 'merged-document.pdf');
    } catch {
      setError('Failed to build merged PDF. Please check your source files and try again.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handleSplitDownload() {
    if (!isPro) {
      openProModal();
      return;
    }

    const indices = parseSplitRange(splitRange, pages.length);
    const filtered = indices.map((idx) => pages[idx]).filter(Boolean);
    if (filtered.length === 0) {
      setError('Enter a valid range like 1-3, 5.');
      return;
    }

    setError('');
    setBusyAction('split');
    try {
      const pdfBytes = await buildMergedPdfBytes(sources, filtered, {
        watermark,
        pageNumberFormat,
        metadata,
        isPro,
      });
      downloadBlob(pdfBytes, 'application/pdf', 'split-document.pdf');
    } catch {
      setError('Failed to build split PDF. Please check your source files and try again.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handleSplitZipDownload() {
    if (pages.length === 0) return;
    const targetPages =
      selectedIds.size > 0 ? pages.filter((page) => selectedIds.has(page.id)) : pages;
    if (targetPages.length === 0) return;

    setError('');
    setBusyAction('zip');
    try {
      const zipBytes = await buildSplitZipBytes(sources, targetPages, {
        watermark,
        pageNumberFormat,
        metadata,
        isPro,
      });
      downloadBlob(zipBytes, 'application/zip', 'split-pages.zip');
    } catch {
      setError('Failed to create PDF ZIP archive. Please try again.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handlePngZipDownload() {
    if (pages.length === 0) return;
    const targetPages =
      selectedIds.size > 0 ? pages.filter((page) => selectedIds.has(page.id)) : pages;
    if (targetPages.length === 0) return;

    setError('');
    setBusyAction('png-zip');
    try {
      const zipBytes = await buildPngZipBytes(sources, targetPages, {
        watermark,
        pageNumberFormat,
        metadata,
        isPro,
      });
      downloadBlob(zipBytes, 'application/zip', 'pdf-pages-2x-png.zip');
    } catch {
      setError('Failed to render 2x PNG ZIP archive. Please try again.');
    } finally {
      setBusyAction('idle');
    }
  }

  const handleAppendCleanedPdf = useCallback(
    (pdfBytes: Uint8Array, filename: string, pageCount: number): boolean => {
      if (!isPro && activeSourceCount + 1 > 3) {
        openProModal();
        return false;
      }
      const sourceId = crypto.randomUUID();
      const newSource: SourcePdf = {
        id: sourceId,
        name: filename,
        bytes: pdfBytes,
        kind: 'pdf',
      };
      const addedPages: PageEntry[] = [];
      for (let i = 0; i < pageCount; i++) {
        addedPages.push({
          id: crypto.randomUUID(),
          sourceId,
          sourceName: filename,
          pageIndex: i,
          rotation: 0,
          kind: 'pdf',
        });
      }
      setSources((prev) => [...prev, newSource]);
      commitPageMutation((prev) => [...prev, ...addedPages]);
      return true;
    },
    [isPro, activeSourceCount, commitPageMutation]
  );

  function handleCardDragOver(event: DragEvent<HTMLDivElement>, index: number) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragIndex !== null && dragIndex !== index) {
      setDropTargetIndex(index);
    }
  }

  function handleCardDrop(event: DragEvent<HTMLDivElement>, targetIndex: number) {
    event.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      reorderPage(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDropTargetIndex(null);
  }

  const selectedCount = selectedIds.size;
  const targetExportCount = selectedCount > 0 ? selectedCount : pages.length;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        multiple
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = '';
        }}
      />

      <DropOverlay
        onDropFiles={(dropped) => void handleFiles(dropped)}
        title="Drop PDFs or Images into Workbench"
        subtitle="PDFs, JPGs, and PNGs load locally and convert images to centered A4 pages"
        acceptLabel="PDF • JPG • PNG • 0B uploaded"
        disabled={busy || (mode !== 'organize' && mode !== 'sign')}
      />

      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="PDF Studio workbench mode"
          className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center"
        >
          {WORKBENCH_MODES.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setError('');
                  setMode(item.id);
                }}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden items-center gap-2 pr-2 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400 md:flex">
          <span>{pages.length} PAGE{pages.length === 1 ? '' : 'S'}</span>
          <span>•</span>
          <span>{isPro ? 'PRO' : `${activeSourceCount}/3 FREE`}</span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-400"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError('')}
            className="rounded p-0.5 hover:bg-red-500/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {mode === 'compress' ? (
        <PdfCompressPanel
          sources={sources}
          pages={pages}
          metadata={metadata}
          watermark={watermark}
          pageNumberFormat={pageNumberFormat}
          isPro={isPro}
          onLoadSample={handleLoadSample}
          onError={setError}
        />
      ) : mode === 'sign' ? (
        <PdfSignPanel
          sources={sources}
          pages={pages}
          metadata={metadata}
          onAddFiles={handleFiles}
          onLoadSample={handleLoadSample}
          onError={setError}
        />
      ) : mode === 'scan' ? (
        <PdfScanPanel
          onAppendCleanedPdf={handleAppendCleanedPdf}
          onSwitchToOrganize={() => setMode('organize')}
          onError={setError}
        />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]">
          <InspectorSection
            title="Document"
            badge={isPro ? 'PRO' : `${activeSourceCount}/3 FREE`}
          >
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2">
                <p className="font-mono text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                  Pages
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {pages.length}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2">
                <p className="font-mono text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                  Files
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {activeSourceCount}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2">
                <p className="font-mono text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                  Sel
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {selectedCount}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>{busyAction === 'import' ? 'Importing...' : 'Add PDFs or Images'}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLoadSample()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'sample' ? 'Generating...' : 'Load Sample 3-Page PDF'}
                </span>
              </button>
            </div>
          </InspectorSection>

          <InspectorSection
            title="Watermark"
            badge={!isPro ? 'PRO' : watermark.text.trim() ? 'ON' : 'OFF'}
            action={
              !isPro ? (
                <button
                  type="button"
                  onClick={() => openProModal()}
                  className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  <Lock className="h-2.5 w-2.5" />
                  <span>Unlock</span>
                </button>
              ) : undefined
            }
          >
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="pdf-watermark-input"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Watermark Text
                </label>
                <input
                  id="pdf-watermark-input"
                  type="text"
                  value={watermark.text}
                  readOnly={!isPro}
                  aria-disabled={!isPro}
                  onClick={() => !isPro && openProModal()}
                  onChange={(event) =>
                    isPro &&
                    setWatermark((prev) => ({
                      ...prev,
                      text: event.target.value,
                    }))
                  }
                  placeholder="CONFIDENTIAL"
                  className={`mt-1.5 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500 dark:focus:border-zinc-500 ${
                    !isPro ? 'cursor-pointer opacity-60' : ''
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Layout Mode
                </span>
                <SegmentedControl
                  options={WATERMARK_MODE_OPTIONS}
                  value={watermark.mode}
                  onChange={(mode) => setWatermark((prev) => ({ ...prev, mode }))}
                  ariaLabel="Watermark layout mode"
                  className="w-full grid grid-cols-2"
                />
              </div>

              <SliderField
                label="Opacity"
                value={watermark.opacity}
                min={0.05}
                max={0.6}
                step={0.05}
                formatValue={(val) => val.toFixed(2)}
                onChange={(opacity) => setWatermark((prev) => ({ ...prev, opacity }))}
              />

              <SliderField
                label="Font Size"
                value={watermark.fontSize}
                min={18}
                max={72}
                step={2}
                unit="pt"
                onChange={(fontSize) => setWatermark((prev) => ({ ...prev, fontSize }))}
              />
            </div>
          </InspectorSection>

          <InspectorSection
            title="Page Numbers"
            badge={!isPro ? 'PRO' : pageNumberFormat === 'none' ? 'OFF' : 'ON'}
          >
            <SegmentedControl
              options={PAGE_NUMBER_OPTIONS}
              value={isPro ? pageNumberFormat : 'none'}
              onChange={handlePageNumberSelect}
              ariaLabel="Page number format"
              className="w-full grid grid-cols-3"
            />
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Stamps bottom-center pagination onto exported PDFs.
            </p>
          </InspectorSection>

          <InspectorSection title="PDF Metadata">
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="pdf-meta-title"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Title
                </label>
                <input
                  id="pdf-meta-title"
                  type="text"
                  value={metadata.title}
                  onChange={(event) =>
                    setMetadata((prev) => ({ ...prev, title: event.target.value }))
                  }
                  placeholder="Document Title"
                  className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="pdf-meta-author"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Author
                </label>
                <input
                  id="pdf-meta-author"
                  type="text"
                  value={metadata.author}
                  onChange={(event) =>
                    setMetadata((prev) => ({ ...prev, author: event.target.value }))
                  }
                  placeholder="Author Name"
                  className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="pdf-meta-subject"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Subject
                </label>
                <input
                  id="pdf-meta-subject"
                  type="text"
                  value={metadata.subject}
                  onChange={(event) =>
                    setMetadata((prev) => ({ ...prev, subject: event.target.value }))
                  }
                  placeholder="Subject or Summary"
                  className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
                />
              </div>
            </div>
          </InspectorSection>

          <InspectorSection
            title="Extract Range"
            badge={!isPro ? 'PRO' : undefined}
          >
            <div className="flex gap-1.5">
              <input
                id="pdf-split-range-input"
                type="text"
                value={splitRange}
                onChange={(event) => setSplitRange(event.target.value)}
                placeholder="1-2, 4"
                aria-label="Split page range"
                className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-500"
              />
              <button
                type="button"
                disabled={busy || pages.length === 0}
                onClick={() => void handleSplitDownload()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>{busyAction === 'split' ? 'Splitting...' : 'Split'}</span>
              </button>
            </div>
          </InspectorSection>

          <InspectorSection title="Export">
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy || pages.length === 0}
                onClick={() => void handleMergedDownload()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'merge'
                    ? 'Building PDF...'
                    : `Download Merged PDF (${pages.length})`}
                </span>
              </button>

              <button
                type="button"
                disabled={busy || pages.length === 0}
                onClick={() => void handleSplitZipDownload()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'zip'
                    ? 'Zipping PDFs...'
                    : selectedCount > 0
                      ? `Split Selected PDF ZIP (${selectedCount})`
                      : `Split All to PDF ZIP (${targetExportCount})`}
                </span>
              </button>

              <button
                type="button"
                disabled={busy || pages.length === 0}
                onClick={() => void handlePngZipDownload()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'png-zip'
                    ? 'Rendering 2x PNGs...'
                    : selectedCount > 0
                      ? `Export Selected PNG ZIP 2x (${selectedCount})`
                      : `Export Pages as PNG ZIP 2x (${targetExportCount})`}
                </span>
              </button>
            </div>
          </InspectorSection>
        </aside>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!canUndo || busy}
                onClick={handleUndo}
                title="Undo (⌘Z / Ctrl+Z)"
                aria-label="Undo"
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo</span>
                <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                  {history.past.length}
                </span>
              </button>

              <button
                type="button"
                disabled={!canRedo || busy}
                onClick={handleRedo}
                title="Redo (⌘⇧Z / Ctrl+Shift+Z)"
                aria-label="Redo"
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span>Redo</span>
                <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                  {history.future.length}
                </span>
              </button>

              <span className="hidden h-4 w-px bg-zinc-200 dark:bg-zinc-800 sm:inline-block" />

              <span className="hidden font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 sm:inline">
                Shift+Click range • Drag to reorder
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {pages.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={selectedCount === pages.length ? clearSelection : selectAllPages}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span>
                      {selectedCount === pages.length ? 'Clear Selection' : 'Select All'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={clearAll}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:text-red-600 disabled:opacity-40 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {pages.length === 0 ? (
            <EmptyWorkbench
              icon={<FileText className="h-5 w-5" />}
              title="Drop PDFs or Images to Organize"
              description="Merge PDFs, mix JPG/PNG images as A4 pages, reorder thumbnails, rotate, apply diagonal or tiled watermarks, edit PDF metadata, and export to PDF or 2x DPI PNG ZIP."
              primaryActionLabel="Select PDFs or Images"
              onPrimaryAction={() => fileInputRef.current?.click()}
              sampleActionLabel={
                busyAction === 'sample' ? 'Generating Sample...' : 'Load Sample 3-Page PDF'
              }
              onLoadSample={() => void handleLoadSample()}
              accept={ACCEPTED_FILE_TYPES}
              multiple
              onFilesSelected={(files) => void handleFiles(files)}
              hint="PDF, JPG, PNG • Drag files anywhere on window • 100% local"
              className="min-h-[460px]"
            />
          ) : (
            <div className="workbench-canvas relative min-h-[460px] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {pages.map((page, index) => (
                  <PageCard
                    key={page.id}
                    page={page}
                    source={sourceMap.get(page.sourceId)}
                    index={index}
                    total={pages.length}
                    selected={selectedIds.has(page.id)}
                    isDragging={dragIndex === index}
                    isDropTarget={dropTargetIndex === index && dragIndex !== index}
                    onToggleSelect={toggleSelectPage}
                    onMove={movePage}
                    onRotate={rotatePage}
                    onRemove={removePage}
                    onDragStart={(startIdx) => setDragIndex(startIdx)}
                    onDragEnter={(enterIdx) => {
                      if (dragIndex !== null && dragIndex !== enterIdx) {
                        setDropTargetIndex(enterIdx);
                      }
                    }}
                    onDragOver={handleCardDragOver}
                    onDrop={handleCardDrop}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDropTargetIndex(null);
                    }}
                  />
                ))}
              </div>

              {selectedCount > 0 && (
                <div
                  role="region"
                  aria-label="Bulk page actions"
                  className="sticky bottom-4 z-20 mx-auto mt-5 flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/95 px-3 py-2 text-white shadow-2xl backdrop-blur-xs dark:border-zinc-200 dark:bg-white/95 dark:text-zinc-950"
                >
                  <span className="px-1.5 font-mono text-xs font-semibold tabular-nums">
                    {selectedCount} selected
                  </span>

                  <span className="h-4 w-px bg-zinc-700 dark:bg-zinc-300" />

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBulkRotate}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-45 dark:bg-zinc-950/10 dark:text-zinc-950 dark:hover:bg-zinc-950/20"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Bulk Rotate (+90°)</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExtractSelectedPdf()}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white px-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-45 dark:bg-zinc-950 dark:text-white dark:hover:bg-zinc-800"
                  >
                    <FileOutput className="h-3.5 w-3.5" />
                    <span>
                      {busyAction === 'extract'
                        ? 'Extracting...'
                        : 'Extract Selected to PDF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBulkDelete}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md bg-red-500/20 px-2.5 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/35 disabled:opacity-45 dark:bg-red-500/15 dark:text-red-700 dark:hover:bg-red-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Bulk Delete</span>
                  </button>

                  <button
                    type="button"
                    onClick={clearSelection}
                    aria-label="Clear selection"
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white dark:text-zinc-600 dark:hover:bg-zinc-950/10 dark:hover:text-zinc-950"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear Selection</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
