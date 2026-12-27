import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord } from '../../lib/storage';
import BibliographyStage from './BibliographyStage';
import { downloadBibtexFile } from './bibtex';
import SourceFormPanel from './SourceFormPanel';
import {
  createEmptyCitation,
  createSampleBibliography,
  normalizeCitationSource,
  type CitationSource,
  type CitationStyle,
  type SortOrder,
} from './types';

export default function CitationsWorkbench() {
  const [sources, setSources] = useState<CitationSource[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isPro, setIsPro] = useState(false);

  const [style, setStyle] = useState<CitationStyle>('apa');
  const [sortOrder, setSortOrder] = useState<SortOrder>('az');
  const [draft, setDraft] = useState<CitationSource>(() => createEmptyCitation('journal'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  function flashStatus(message: string) {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(message);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? null : prev));
      statusTimerRef.current = null;
    }, 4500);
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);

    let cancelled = false;
    listRecords('citations')
      .then((records) => {
        if (cancelled) return;
        const normalized = records.map((rec) =>
          normalizeCitationSource(rec.payload, rec.id)
        );
        setSources(normalized);
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load saved citations from IndexedDB.');
          setHydrated(true);
        }
      });

    const handleProChange = () => {
      setIsPro(getProStatus().isPro);
    };
    window.addEventListener('pro-status-changed', handleProChange);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  async function persistSource(source: CitationSource) {
    await saveRecord({
      id: source.id,
      category: 'citations',
      name: source.title.trim() || 'Untitled Source',
      updatedAt: source.updatedAt,
      payload: source,
    });
  }

  async function handleSaveSource(source: CitationSource) {
    setErrorMessage(null);
    const exists = sources.some((item) => item.id === source.id);
    try {
      await persistSource(source);
      setSources((prev) =>
        exists
          ? prev.map((item) => (item.id === source.id ? source : item))
          : [source, ...prev]
      );
      setEditingId(null);
      setDraft(createEmptyCitation(source.sourceType));
      flashStatus(
        exists
          ? `Updated "${source.title.trim()}" in IndexedDB.`
          : `Saved "${source.title.trim()}" to IndexedDB.`
      );
    } catch {
      setErrorMessage('Failed to save citation to IndexedDB.');
    }
  }

  async function handleDeleteSource(id: string) {
    setErrorMessage(null);
    const target = sources.find((s) => s.id === id);
    try {
      await deleteRecord(id);
      setSources((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setDraft(createEmptyCitation());
      }
      flashStatus(
        target?.title ? `Removed "${target.title}".` : 'Removed citation from bibliography.'
      );
    } catch {
      setErrorMessage('Failed to delete citation from IndexedDB.');
    }
  }

  async function handleClearAll() {
    setErrorMessage(null);
    try {
      await Promise.all(sources.map((s) => deleteRecord(s.id)));
      setSources([]);
      setEditingId(null);
      setDraft(createEmptyCitation());
      flashStatus('Cleared all saved citations from IndexedDB.');
    } catch {
      setErrorMessage('Failed to clear all citations from IndexedDB.');
    }
  }

  async function handleLoadSample() {
    setErrorMessage(null);
    const samples = createSampleBibliography();
    try {
      await Promise.all(samples.map((item) => persistSource(item)));
      setSources((prev) => {
        const map = new Map(prev.map((item) => [item.id, item]));
        for (const sample of samples) {
          map.set(sample.id, sample);
        }
        return Array.from(map.values());
      });
      flashStatus('Loaded 5 sample sources across Journal, Book, Conference, Website, and Video.');
    } catch {
      setErrorMessage('Unable to save sample bibliography to IndexedDB.');
    }
  }

  function handleEditSource(source: CitationSource) {
    setEditingId(source.id);
    setDraft({
      ...source,
      authors: source.authors.map((a) => ({ ...a })),
    });
    const titleEl = document.getElementById('cit-title');
    if (titleEl) {
      titleEl.focus({ preventScroll: false });
    }
  }

  function handleCancelEdit() {
    setEditingId(null);
    setDraft(createEmptyCitation());
  }

  function handleResetForm() {
    setEditingId(null);
    setDraft(createEmptyCitation(draft.sourceType));
  }

  function handleFocusTitleInput() {
    const titleEl = document.getElementById('cit-title');
    if (titleEl) {
      titleEl.focus();
    }
  }

  function handleDownloadBibtex(list: CitationSource[]) {
    if (list.length === 0) return;
    setErrorMessage(null);
    try {
      downloadBibtexFile(list);
      flashStatus(`Exported ${list.length} BibTeX entries to references.bib.`);
    } catch {
      setErrorMessage('Unable to generate BibTeX export file.');
    }
  }

  async function handleExportDocx(list: CitationSource[]) {
    if (list.length === 0) return;
    setErrorMessage(null);
    if (!isPro) {
      openProModal();
      return;
    }
    setIsExportingDocx(true);
    try {
      const { exportCitationsDocx } = await import('./exportDocx');
      await exportCitationsDocx(list, style);
      flashStatus(`Exported formatted ${style.toUpperCase()} References (.docx).`);
    } catch {
      setErrorMessage('Unable to generate formatted Word .docx file.');
    } finally {
      setIsExportingDocx(false);
    }
  }

  return (
    <div className="space-y-4">
      {(errorMessage || statusMessage) && (
        <div className="space-y-2">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="rounded p-0.5 hover:bg-rose-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                aria-label="Dismiss notice"
                className="rounded p-0.5 hover:bg-emerald-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)]">
        <SourceFormPanel
          draft={draft}
          isEditing={editingId !== null}
          style={style}
          onChange={setDraft}
          onSubmit={handleSaveSource}
          onCancelEdit={handleCancelEdit}
          onResetForm={handleResetForm}
        />

        <BibliographyStage
          sources={sources}
          hydrated={hydrated}
          style={style}
          sortOrder={sortOrder}
          isPro={isPro}
          isExportingDocx={isExportingDocx}
          editingId={editingId}
          onStyleChange={setStyle}
          onSortOrderChange={setSortOrder}
          onLoadSample={handleLoadSample}
          onEditSource={handleEditSource}
          onDeleteSource={handleDeleteSource}
          onClearAll={handleClearAll}
          onDownloadBibtex={handleDownloadBibtex}
          onExportDocx={handleExportDocx}
          onFocusTitleInput={handleFocusTitleInput}
        />
      </div>
    </div>
  );
}
