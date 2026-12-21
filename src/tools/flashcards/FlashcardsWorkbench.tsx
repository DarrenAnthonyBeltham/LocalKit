import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Edit3,
  FolderPlus,
  Lock,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DropOverlay,
  EmptyWorkbench,
  SegmentedControl,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord } from '../../lib/storage';
import { consumeHandoffPayloads } from '../../lib/transfer';
import {
  exportDeckAsAnkiCsv,
  exportDeckAsAnkiTsv,
  parseAnkiImportFile,
} from './ankiCodec';
import DeckEditorView from './DeckEditorView';
import { applySm2Review } from './sm2';
import StudyView from './StudyView';
import {
  FREE_DECK_LIMIT,
  SAMPLE_CS_DECK_NAME,
  createDeck,
  createFlashcard,
  createSampleCsDeck,
  isCardDue,
  normalizeDeck,
  type Flashcard,
  type FlashcardDeck,
  type FlashcardMode,
  type FlashcardRating,
} from './types';

const MODE_OPTIONS = [
  { value: 'study', label: 'Study Mode' },
  { value: 'editor', label: 'Deck Editor' },
] as const;

export default function FlashcardsWorkbench() {
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [mode, setMode] = useState<FlashcardMode>('study');
  const [hydrated, setHydrated] = useState(false);
  const [isPro, setIsPro] = useState(false);

  const [creatingDeck, setCreatingDeck] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');
  const [renamingDeck, setRenamingDeck] = useState(false);
  const [renameDeckName, setRenameDeckName] = useState('');
  const [confirmDeleteDeckId, setConfirmDeleteDeckId] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const statusTimerRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  function flashStatus(message: string) {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(message);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
      statusTimerRef.current = null;
    }, 4500);
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);

    let cancelled = false;
    listRecords('flashcards')
      .then(async (records) => {
        if (cancelled) return;
        let normalized = records.map((rec) =>
          normalizeDeck(rec.payload, rec.id, rec.name)
        );

        try {
          const handoffs = await consumeHandoffPayloads('notes-to-flashcards');
          const first = handoffs[handoffs.length - 1];
          if (!cancelled && first && first.payload.cards.length > 0) {
            const proActive = getProStatus().isPro;
            if (!proActive && normalized.length >= FREE_DECK_LIMIT) {
              setErrorMessage(
                `Free tier supports up to ${FREE_DECK_LIMIT} decks. Unlock Pro to import the deck from PDF Notes.`
              );
            } else {
              const builtCards = first.payload.cards.map((c, idx) =>
                createFlashcard(c.front, c.back, c.tags ?? [], Date.now() + idx)
              );
              const deck = createDeck(
                first.payload.deckTitle || 'Imported Study Notes Deck',
                'Imported locally from PDF Study Notes Extractor.',
                builtCards
              );
              await saveRecord({
                id: deck.id,
                category: 'flashcards',
                name: deck.name,
                updatedAt: deck.updatedAt,
                payload: deck,
              });
              normalized = [deck, ...normalized];
              flashStatus(`Imported ${builtCards.length} flashcards from PDF Study Notes.`);
            }
          }
        } catch {}

        if (!cancelled) {
          setDecks(normalized);
          setActiveDeckId(normalized[0]?.id ?? null);
          setHydrated(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load flashcard decks from IndexedDB.');
          setHydrated(true);
        }
      });

    const handleProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handleProChange);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const activeDeck = useMemo(
    () => decks.find((deck) => deck.id === activeDeckId) ?? decks[0] ?? null,
    [decks, activeDeckId]
  );

  async function persistDeck(deck: FlashcardDeck) {
    await saveRecord({
      id: deck.id,
      category: 'flashcards',
      name: deck.name,
      updatedAt: deck.updatedAt,
      payload: deck,
    });
  }

  async function upsertDeck(nextDeck: FlashcardDeck): Promise<boolean> {
    try {
      await persistDeck(nextDeck);
      setDecks((prev) => {
        const exists = prev.some((item) => item.id === nextDeck.id);
        const updated = exists
          ? prev.map((item) => (item.id === nextDeck.id ? nextDeck : item))
          : [nextDeck, ...prev];
        return updated.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      });
      return true;
    } catch {
      setErrorMessage('Failed to save flashcard deck to IndexedDB.');
      return false;
    }
  }

  function startNewDeckFlow() {
    setErrorMessage('');
    if (!isPro && decks.length >= FREE_DECK_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_DECK_LIMIT} decks. Unlock LocalKit Pro for unlimited decks.`
      );
      openProModal();
      return;
    }
    setCreatingDeck(true);
    setRenamingDeck(false);
    setConfirmDeleteDeckId(null);
    setNewDeckName('');
  }

  async function submitNewDeck(event?: React.SyntheticEvent<HTMLFormElement>) {
    if (event) {
      event.preventDefault();
    }
    setErrorMessage('');
    if (!isPro && decks.length >= FREE_DECK_LIMIT) {
      openProModal();
      return;
    }
    const trimmed = newDeckName.trim() || `Deck ${decks.length + 1}`;
    const deck = createDeck(trimmed);
    const saved = await upsertDeck(deck);
    if (saved) {
      setActiveDeckId(deck.id);
      setCreatingDeck(false);
      setNewDeckName('');
      setMode('editor');
      flashStatus(`Created deck "${deck.name}".`);
    }
  }

  async function submitRenameDeck(event?: React.SyntheticEvent<HTMLFormElement>) {
    if (event) {
      event.preventDefault();
    }
    if (!activeDeck) return;
    const trimmed = renameDeckName.trim();
    if (!trimmed) return;
    const updated: FlashcardDeck = {
      ...activeDeck,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    };
    const saved = await upsertDeck(updated);
    if (saved) {
      setRenamingDeck(false);
      flashStatus(`Renamed deck to "${trimmed}".`);
    }
  }

  async function handleDeleteDeck(deckId: string) {
    setErrorMessage('');
    try {
      await deleteRecord(deckId);
      const remaining = decks.filter((deck) => deck.id !== deckId);
      setDecks(remaining);
      setConfirmDeleteDeckId(null);
      if (activeDeck?.id === deckId) {
        setActiveDeckId(remaining[0]?.id ?? null);
      }
      flashStatus('Deleted deck from IndexedDB.');
    } catch {
      setErrorMessage('Unable to delete deck from IndexedDB.');
    }
  }

  async function handleLoadSampleCsDeck() {
    setErrorMessage('');
    const existingSample = decks.find((deck) => deck.name === SAMPLE_CS_DECK_NAME);
    if (existingSample && !isPro && decks.length >= FREE_DECK_LIMIT) {
      setActiveDeckId(existingSample.id);
      setMode('study');
      flashStatus(`Selected existing "${existingSample.name}" deck.`);
      return;
    }

    if (!isPro && decks.length >= FREE_DECK_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_DECK_LIMIT} decks. Delete a deck or unlock LocalKit Pro to add the Sample CS Algorithms Deck.`
      );
      openProModal();
      return;
    }

    const sampleDeck = createSampleCsDeck();
    const saved = await upsertDeck(sampleDeck);
    if (saved) {
      setActiveDeckId(sampleDeck.id);
      setMode('study');
      flashStatus(`Loaded "${sampleDeck.name}" (${sampleDeck.cards.length} cards).`);
    }
  }

  async function handleRateCard(cardId: string, rating: FlashcardRating) {
    if (!activeDeck) return;
    const now = Date.now();
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: new Date(now).toISOString(),
      cards: activeDeck.cards.map((card) =>
        card.id === cardId ? applySm2Review(card, rating, now) : card
      ),
    };
    await upsertDeck(updatedDeck);
  }

  async function handleAddCard(card: Flashcard) {
    if (!activeDeck) return;
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: new Date().toISOString(),
      cards: [card, ...activeDeck.cards],
    };
    const saved = await upsertDeck(updatedDeck);
    if (saved) {
      flashStatus('Added card to deck.');
    }
  }

  async function handleAddCardsBulk(newCards: Flashcard[]) {
    if (!activeDeck || newCards.length === 0) return;
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: new Date().toISOString(),
      cards: [...newCards, ...activeDeck.cards],
    };
    const saved = await upsertDeck(updatedDeck);
    if (saved) {
      flashStatus(`Imported ${newCards.length} cards into "${activeDeck.name}".`);
    }
  }

  async function handleUpdateCard(updatedCard: Flashcard) {
    if (!activeDeck) return;
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: new Date().toISOString(),
      cards: activeDeck.cards.map((card) =>
        card.id === updatedCard.id ? updatedCard : card
      ),
    };
    const saved = await upsertDeck(updatedDeck);
    if (saved) {
      flashStatus('Updated card.');
    }
  }

  async function handleDeleteCard(cardId: string) {
    if (!activeDeck) return;
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: new Date().toISOString(),
      cards: activeDeck.cards.filter((card) => card.id !== cardId),
    };
    const saved = await upsertDeck(updatedDeck);
    if (saved) {
      flashStatus('Removed card.');
    }
  }

  async function handleResetCardProgress(cardId: string) {
    if (!activeDeck) return;
    const now = Date.now();
    const isoNow = new Date(now).toISOString();
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      updatedAt: isoNow,
      cards: activeDeck.cards.map((card) =>
        card.id === cardId
          ? {
              ...card,
              easeFactor: 2.5,
              intervalDays: 0,
              repetitions: 0,
              lapses: 0,
              nextDueAt: now,
              lastReviewedAt: null,
              updatedAt: isoNow,
            }
          : card
      ),
    };
    const saved = await upsertDeck(updatedDeck);
    if (saved) {
      flashStatus('Reset card SM-2 scheduling to New.');
    }
  }

  async function handleImportFiles(files: File[]) {
    setErrorMessage('');
    const file = files[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.tsv') && !lower.endsWith('.txt') && !lower.endsWith('.csv')) {
      setErrorMessage('Unsupported file type. Drop or select a .tsv, .txt, or .csv Anki file.');
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseAnkiImportFile(text, file.name);
      if (parsed.cards.length === 0) {
        setErrorMessage('No valid Front/Back cards were found in that file.');
        return;
      }

      const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      const importTitle = parsed.deckNameHint || fallbackTitle || 'Imported Deck';

      if (isPro || decks.length < FREE_DECK_LIMIT) {
        const importedDeck = createDeck(importTitle, `Imported from ${file.name}`, parsed.cards);
        const saved = await upsertDeck(importedDeck);
        if (saved) {
          setActiveDeckId(importedDeck.id);
          flashStatus(
            `Imported ${parsed.cards.length} cards into new deck "${importedDeck.name}".`
          );
        }
        return;
      }

      if (activeDeck) {
        const mergedDeck: FlashcardDeck = {
          ...activeDeck,
          updatedAt: new Date().toISOString(),
          cards: [...parsed.cards, ...activeDeck.cards],
        };
        const saved = await upsertDeck(mergedDeck);
        if (saved) {
          flashStatus(
            `Imported ${parsed.cards.length} cards into "${activeDeck.name}" (Free tier limit: ${FREE_DECK_LIMIT} decks).`
          );
        }
      }
    } catch {
      setErrorMessage('Unable to read or parse the selected Anki TSV/CSV file.');
    }
  }

  function handleExportTsv() {
    setErrorMessage('');
    if (!isPro) {
      openProModal();
      return;
    }
    if (!activeDeck) return;
    exportDeckAsAnkiTsv(activeDeck);
    flashStatus(`Exported "${activeDeck.name}" as Anki TSV.`);
  }

  function handleExportCsv() {
    setErrorMessage('');
    if (!isPro) {
      openProModal();
      return;
    }
    if (!activeDeck) return;
    exportDeckAsAnkiCsv(activeDeck);
    flashStatus(`Exported "${activeDeck.name}" as Anki CSV.`);
  }

  const now = Date.now();

  return (
    <div className="space-y-4">
      <DropOverlay
        onDropFiles={handleImportFiles}
        acceptLabel="Anki .tsv / .txt / .csv • 100% local parse"
        title="Drop Anki TSV or CSV deck to import"
        subtitle="Cards are parsed locally in your browser and saved to IndexedDB"
      />

      <input
        ref={importInputRef}
        type="file"
        accept=".tsv,.txt,.csv,text/tab-separated-values,text/csv,text/plain"
        onChange={(event) => {
          const files = event.target.files ? Array.from(event.target.files) : [];
          if (files.length > 0) {
            handleImportFiles(files);
          }
          event.target.value = '';
        }}
        className="hidden"
      />

      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3 sm:p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {decks.length > 0 && activeDeck ? (
              <>
                {renamingDeck ? (
                  <form onSubmit={submitRenameDeck} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={renameDeckName}
                      onChange={(event) => setRenameDeckName(event.target.value)}
                      aria-label="Rename deck"
                      autoFocus
                      className="h-8 w-48 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-950 dark:text-white outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save deck name"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel rename"
                      onClick={() => setRenamingDeck(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Select flashcard deck"
                      value={activeDeck.id}
                      onChange={(event) => {
                        setActiveDeckId(event.target.value);
                        setConfirmDeleteDeckId(null);
                      }}
                      className="h-8 max-w-[240px] sm:max-w-[280px] rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-950 dark:text-white outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                    >
                      {decks.map((deck) => {
                        const due = deck.cards.filter((card) => isCardDue(card, now)).length;
                        return (
                          <option key={deck.id} value={deck.id}>
                            {deck.name} ({due} due / {deck.cards.length})
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setRenamingDeck(true);
                        setRenameDeckName(activeDeck.name);
                        setCreatingDeck(false);
                      }}
                      title="Rename active deck"
                      aria-label="Rename active deck"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteDeckId === activeDeck.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteDeck(activeDeck.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDeckId(null)}
                          className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs text-zinc-600 dark:text-zinc-400"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDeckId(activeDeck.id)}
                        title="Delete active deck"
                        aria-label="Delete active deck"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-600 hover:border-red-300 hover:text-red-600 dark:text-zinc-400 dark:hover:border-red-800 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : null}

            {creatingDeck ? (
              <form onSubmit={submitNewDeck} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newDeckName}
                  onChange={(event) => setNewDeckName(event.target.value)}
                  placeholder="New deck name..."
                  aria-label="New deck name"
                  autoFocus
                  className="h-8 w-44 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-white outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingDeck(false)}
                  aria-label="Cancel new deck"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={startNewDeckFlow}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>New Deck</span>
                {!isPro && decks.length >= FREE_DECK_LIMIT && (
                  <Lock className="h-3 w-3 text-zinc-400" />
                )}
              </button>
            )}

            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
              {isPro ? `${decks.length} decks (Pro)` : `${decks.length}/${FREE_DECK_LIMIT} decks (Free)`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeDeck && (
              <SegmentedControl
                options={MODE_OPTIONS}
                value={mode}
                onChange={setMode}
                ariaLabel="Flashcards studio mode"
              />
            )}

            <button
              type="button"
              onClick={handleLoadSampleCsDeck}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Sample CS Deck</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import TSV/CSV</span>
            </button>

            {activeDeck && (
              <>
                <button
                  type="button"
                  onClick={handleExportTsv}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  {isPro ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3 w-3 text-zinc-400" />
                  )}
                  <span>Export TSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  {isPro ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3 w-3 text-zinc-400" />
                  )}
                  <span>Export CSV</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3.5 py-2 font-mono text-xs text-zinc-700 dark:text-zinc-300"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss status"
            className="rounded p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!hydrated ? (
        <div className="workbench-canvas flex min-h-[320px] items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            Loading flashcard decks from IndexedDB...
          </span>
        </div>
      ) : !activeDeck ? (
        <EmptyWorkbench
          icon={<BookOpen className="h-5 w-5" />}
          title="No flashcard decks in local storage"
          description="Create your own spaced repetition deck, drop an Anki TSV/CSV export file anywhere, or start immediately with the built-in CS Algorithms deck."
          primaryActionLabel="Create Blank Deck"
          onPrimaryAction={startNewDeckFlow}
          sampleActionLabel="Load Sample CS Algorithms Deck"
          onLoadSample={handleLoadSampleCsDeck}
          hint="SM-2 Spaced Repetition • Keyboard Shortcuts (Space, 1-4) • 100% Offline IndexedDB"
        />
      ) : mode === 'study' ? (
        <StudyView
          deck={activeDeck}
          onRateCard={handleRateCard}
          onSwitchToEditor={() => setMode('editor')}
        />
      ) : (
        <DeckEditorView
          deck={activeDeck}
          onAddCard={handleAddCard}
          onAddCardsBulk={handleAddCardsBulk}
          onUpdateCard={handleUpdateCard}
          onDeleteCard={handleDeleteCard}
          onResetCardProgress={handleResetCardProgress}
          onLoadSampleDeck={handleLoadSampleCsDeck}
        />
      )}
    </div>
  );
}
