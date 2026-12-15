import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { parseBulkPipeText } from './ankiCodec';
import { formatDueStatus } from './sm2';
import { createFlashcard, type Flashcard, type FlashcardDeck } from './types';

interface DeckEditorViewProps {
  deck: FlashcardDeck;
  onAddCard: (card: Flashcard) => void;
  onAddCardsBulk: (cards: Flashcard[]) => void;
  onUpdateCard: (card: Flashcard) => void;
  onDeleteCard: (cardId: string) => void;
  onResetCardProgress: (cardId: string) => void;
  onLoadSampleDeck: () => void;
}

export default function DeckEditorView({
  deck,
  onAddCard,
  onAddCardsBulk,
  onUpdateCard,
  onDeleteCard,
  onResetCardProgress,
  onLoadSampleDeck,
}: DeckEditorViewProps) {
  const [frontInput, setFrontInput] = useState('');
  const [backInput, setBackInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const frontRef = useRef<HTMLTextAreaElement | null>(null);

  const [bulkText, setBulkText] = useState('');
  const [showBulkPanel, setShowBulkPanel] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editTags, setEditTags] = useState('');

  const parsedBulkDrafts = useMemo(() => parseBulkPipeText(bulkText), [bulkText]);

  const filteredCards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return deck.cards;
    return deck.cards.filter(
      (card) =>
        card.front.toLowerCase().includes(query) ||
        card.back.toLowerCase().includes(query) ||
        card.tags.some((tag) => tag.toLowerCase().includes(query))
    );
  }, [deck.cards, searchQuery]);

  function handleQuickCreate(event?: React.SyntheticEvent<HTMLFormElement>) {
    if (event) {
      event.preventDefault();
    }
    const front = frontInput.trim();
    const back = backInput.trim();
    if (!front || !back) return;

    const tags = tagsInput
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);

    onAddCard(createFlashcard(front, back, tags));
    setFrontInput('');
    setBackInput('');
    setTagsInput('');
    frontRef.current?.focus();
  }

  function handleBulkImport() {
    if (parsedBulkDrafts.length === 0) return;
    const baseNow = Date.now();
    const newCards = parsedBulkDrafts.map((draft, index) =>
      createFlashcard(draft.front, draft.back, draft.tags, baseNow + index)
    );
    onAddCardsBulk(newCards);
    setBulkText('');
    setShowBulkPanel(false);
  }

  function startEditing(card: Flashcard) {
    setEditingCardId(card.id);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditTags(card.tags.join(' '));
  }

  function cancelEditing() {
    setEditingCardId(null);
    setEditFront('');
    setEditBack('');
    setEditTags('');
  }

  function saveEditing(card: Flashcard) {
    const front = editFront.trim();
    const back = editBack.trim();
    if (!front || !back) return;
    const tags = editTags
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);

    onUpdateCard({
      ...card,
      front,
      back,
      tags,
      updatedAt: new Date().toISOString(),
    });
    cancelEditing();
  }

  const now = Date.now();

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-4">
        <form
          onSubmit={handleQuickCreate}
          className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Quick Card Creator
            </h2>
            <span className="font-mono text-[11px] text-zinc-400">
              Ctrl+Enter to add
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="flashcard-front-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Front (Prompt)
            </label>
            <textarea
              id="flashcard-front-input"
              ref={frontRef}
              rows={3}
              value={frontInput}
              onChange={(event) => setFrontInput(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault();
                  handleQuickCreate();
                }
              }}
              placeholder="e.g. Time complexity of Dijkstra with a binary heap?"
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="flashcard-back-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Back (Answer)
            </label>
            <textarea
              id="flashcard-back-input"
              rows={3}
              value={backInput}
              onChange={(event) => setBackInput(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault();
                  handleQuickCreate();
                }
              }}
              placeholder="e.g. O((V + E) log V) with non-negative edge weights."
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="flashcard-tags-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Tags (optional)
            </label>
            <input
              id="flashcard-tags-input"
              type="text"
              value={tagsInput}
              onChange={(event) => setTagsInput(event.target.value)}
              placeholder="graphs complexity"
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          <button
            type="submit"
            disabled={!frontInput.trim() || !backInput.trim()}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Card to Deck</span>
          </button>
        </form>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowBulkPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Bulk Paste (Front | Back)</span>
            </button>
            <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
              {showBulkPanel ? 'Open' : 'Expand'}
            </span>
          </div>

          {showBulkPanel && (
            <div className="space-y-2.5 pt-1">
              <textarea
                rows={5}
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                aria-label="Bulk paste Front | Back lines"
                placeholder={'Binary Search | O(log n) on sorted array\nBFS Queue | FIFO level-order traversal'}
                className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {parsedBulkDrafts.length} valid line{parsedBulkDrafts.length === 1 ? '' : 's'} detected
                </span>
                <button
                  type="button"
                  onClick={handleBulkImport}
                  disabled={parsedBulkDrafts.length === 0}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Plus className="h-3 w-3" />
                  <span>Import {parsedBulkDrafts.length || ''} Cards</span>
                </button>
              </div>
            </div>
          )}

          <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 pt-3">
            <button
              type="button"
              onClick={onLoadSampleDeck}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-white dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Load Sample CS Algorithms Deck</span>
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Deck Cards
            </h2>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {filteredCards.length}/{deck.cards.length}
            </span>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Filter cards or tags..."
              aria-label="Filter cards"
              className="h-7 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] pl-8 pr-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="workbench-canvas flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {deck.cards.length === 0
                ? 'No cards in this deck yet'
                : 'No cards match your filter'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              {deck.cards.length === 0
                ? 'Use the Quick Card Creator, Bulk Paste (Front | Back), or Load Sample CS Algorithms Deck.'
                : 'Clear the search filter to see all cards in this deck.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredCards.map((card) => {
              const isEditing = editingCardId === card.id;
              return (
                <div key={card.id} className="p-3.5 sm:p-4">
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Front
                          </label>
                          <textarea
                            rows={2}
                            value={editFront}
                            onChange={(event) => setEditFront(event.target.value)}
                            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Back
                          </label>
                          <textarea
                            rows={2}
                            value={editBack}
                            onChange={(event) => setEditBack(event.target.value)}
                            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={editTags}
                          onChange={(event) => setEditTags(event.target.value)}
                          placeholder="Tags (space or comma separated)"
                          className="h-7 w-full sm:w-60 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                          >
                            <X className="h-3 w-3" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditing(card)}
                            disabled={!editFront.trim() || !editBack.trim()}
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                          >
                            <Check className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                              Front
                            </span>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-xs font-medium text-zinc-950 dark:text-zinc-100">
                              {card.front}
                            </p>
                          </div>
                          <div>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                              Back
                            </span>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-zinc-600 dark:text-zinc-300">
                              {card.back}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.2 text-[10px]">
                            {formatDueStatus(card, now)}
                          </span>
                          <span>EF {card.easeFactor.toFixed(2)}</span>
                          <span>Int {card.intervalDays}d</span>
                          <span>Reps {card.repetitions}</span>
                          {card.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.2 text-[10px]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                        <button
                          type="button"
                          onClick={() => startEditing(card)}
                          title="Edit card"
                          aria-label="Edit card"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onResetCardProgress(card.id)}
                          title="Reset SM-2 progress"
                          aria-label="Reset card SM-2 progress"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          title="Delete card"
                          aria-label="Delete card"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-red-300 hover:text-red-600 dark:text-zinc-400 dark:hover:border-red-800 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
