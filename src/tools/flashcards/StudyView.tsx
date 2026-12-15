import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flame,
  Layers,
  PencilLine,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { formatDueStatus, getRatingPreviews } from './sm2';
import { isCardDue, type Flashcard, type FlashcardDeck, type FlashcardRating } from './types';

interface StudyViewProps {
  deck: FlashcardDeck;
  onRateCard: (cardId: string, rating: FlashcardRating) => void;
  onSwitchToEditor: () => void;
}

function isTypingOrModalContext(target: EventTarget | null): boolean {
  if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
    return true;
  }
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  if (target.closest('dialog, [role="dialog"], [contenteditable="true"]')) {
    return true;
  }
  return false;
}

export default function StudyView({
  deck,
  onRateCard,
  onSwitchToEditor,
}: StudyViewProps) {
  const [practiceAll, setPracticeAll] = useState(false);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [graduatedCount, setGraduatedCount] = useState(0);
  const [totalReviewsInSession, setTotalReviewsInSession] = useState(0);
  const [goodOrEasyCount, setGoodOrEasyCount] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [requeuedCardId, setRequeuedCardId] = useState<string | null>(null);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return deck.cards.filter((card) => isCardDue(card, now)).length;
  }, [deck.cards]);

  function buildQueue(allCardsMode: boolean): string[] {
    const now = Date.now();
    const candidates = allCardsMode
      ? [...deck.cards]
      : deck.cards.filter((card) => isCardDue(card, now));
    candidates.sort((a, b) => a.nextDueAt - b.nextDueAt);
    return candidates.map((card) => card.id);
  }

  useEffect(() => {
    const nextQueue = buildQueue(practiceAll);
    setQueueIds(nextQueue);
    setGraduatedCount(0);
    setTotalReviewsInSession(0);
    setGoodOrEasyCount(0);
    setRevealed(false);
    setRequeuedCardId(null);
  }, [deck.id, practiceAll]);

  useEffect(() => {
    const cardIdSet = new Set(deck.cards.map((card) => card.id));
    setQueueIds((prev) => prev.filter((id) => cardIdSet.has(id)));
  }, [deck.cards]);

  const currentCard: Flashcard | null = useMemo(() => {
    if (queueIds.length === 0) return null;
    const headId = queueIds[0];
    return deck.cards.find((card) => card.id === headId) ?? null;
  }, [deck.cards, queueIds]);

  const ratingPreviews = useMemo(() => {
    if (!currentCard) return null;
    return getRatingPreviews(currentCard, Date.now());
  }, [currentCard]);

  function handleRate(rating: FlashcardRating) {
    if (!currentCard) return;
    const activeId = currentCard.id;
    onRateCard(activeId, rating);

    setTotalReviewsInSession((prev) => prev + 1);
    if (rating === 'good' || rating === 'easy') {
      setGoodOrEasyCount((prev) => prev + 1);
    }

    if (rating === 'again') {
      setQueueIds((prev) => {
        const remaining = prev.slice(1);
        if (remaining.length === 0) {
          return [activeId];
        }
        const insertIndex = Math.min(remaining.length, 3);
        const next = [...remaining];
        next.splice(insertIndex, 0, activeId);
        return next;
      });
      setRequeuedCardId(activeId);
      setRevealed(false);
      return;
    }

    setRequeuedCardId(null);
    setGraduatedCount((prev) => prev + 1);
    setQueueIds((prev) => prev.slice(1));
    setRevealed(false);
  }

  function handleRestartQueue(allMode: boolean) {
    setPracticeAll(allMode);
    setQueueIds(buildQueue(allMode));
    setGraduatedCount(0);
    setTotalReviewsInSession(0);
    setGoodOrEasyCount(0);
    setRevealed(false);
    setRequeuedCardId(null);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingOrModalContext(event.target)) return;
      if (!currentCard) return;

      if (event.code === 'Space') {
        event.preventDefault();
        setRevealed((prev) => !prev);
        return;
      }

      if (!revealed) return;

      if (event.key === '1') {
        event.preventDefault();
        handleRate('again');
      } else if (event.key === '2') {
        event.preventDefault();
        handleRate('hard');
      } else if (event.key === '3') {
        event.preventDefault();
        handleRate('good');
      } else if (event.key === '4') {
        event.preventDefault();
        handleRate('easy');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const sessionTotal = graduatedCount + queueIds.length;
  const progressPercent =
    sessionTotal > 0 ? Math.min(100, Math.round((graduatedCount / sessionTotal) * 100)) : 100;

  const nextScheduledCard = useMemo(() => {
    const now = Date.now();
    const upcoming = deck.cards
      .filter((card) => card.nextDueAt > now)
      .sort((a, b) => a.nextDueAt - b.nextDueAt);
    return upcoming[0] ?? null;
  }, [deck.cards]);

  if (deck.cards.length === 0) {
    return (
      <div className="workbench-canvas flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 px-6 py-16 text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100">
          <Layers className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">
          This deck has no cards yet
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          Switch to the Deck Editor to create cards manually, bulk paste Front | Back lines, or import an Anki TSV/CSV deck.
        </p>
        <button
          type="button"
          onClick={onSwitchToEditor}
          className="mt-5 inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <PencilLine className="h-3.5 w-3.5" />
          <span>Open Deck Editor</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1 font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100">
              <Flame className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
              <span>{dueCount} due today</span>
            </span>
            <span className="font-mono text-xs tabular-readout text-zinc-500 dark:text-zinc-400">
              {deck.cards.length} total cards
            </span>
            {practiceAll && (
              <span className="rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                Practice All Mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-readout text-zinc-600 dark:text-zinc-400">
              Session {graduatedCount}/{sessionTotal} ({progressPercent}%)
            </span>
            {!practiceAll && dueCount < deck.cards.length && (
              <button
                type="button"
                onClick={() => handleRestartQueue(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <Sparkles className="h-3 w-3" />
                <span>Practice All</span>
              </button>
            )}
            {practiceAll && (
              <button
                type="button"
                onClick={() => handleRestartQueue(false)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Due Only</span>
              </button>
            )}
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Study session progress"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800/80"
        >
          <div
            className="h-full rounded-full bg-zinc-950 dark:bg-white transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-8">
        {currentCard && ratingPreviews ? (
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={revealed}
              aria-label={revealed ? 'Flashcard answer revealed. Click or press Space to show front.' : 'Flashcard front. Click or press Space to reveal answer.'}
              onClick={() => setRevealed((prev) => !prev)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  setRevealed((prev) => !prev);
                }
              }}
              className="group relative flex min-h-[280px] sm:min-h-[320px] cursor-pointer flex-col justify-between rounded-xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-[#111113] p-6 sm:p-8 shadow-sm transition-all duration-200 hover:border-zinc-300 dark:hover:border-zinc-700 active:scale-[0.995]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    {revealed ? 'Answer' : 'Prompt'}
                  </span>
                  {requeuedCardId === currentCard.id && (
                    <span className="rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-700 dark:text-zinc-300">
                      Re-queued (Again)
                    </span>
                  )}
                  {currentCard.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <span className="font-mono text-[11px] tabular-readout text-zinc-400 dark:text-zinc-500">
                  {queueIds.length} remaining
                </span>
              </div>

              <div className="my-6 flex flex-1 flex-col justify-center">
                {!revealed ? (
                  <p className="whitespace-pre-wrap text-center text-lg sm:text-xl font-medium leading-relaxed text-zinc-950 dark:text-white">
                    {currentCard.front}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="border-b border-zinc-200/70 dark:border-zinc-800/70 pb-3">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                        Prompt
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                        {currentCard.front}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                        Answer
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-base sm:text-lg font-medium leading-relaxed text-zinc-950 dark:text-white">
                        {currentCard.back}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 dark:border-zinc-800/70 pt-3">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  <span>EF {currentCard.easeFactor.toFixed(2)}</span>
                  <span>Interval {currentCard.intervalDays}d</span>
                  <span>Reps {currentCard.repetitions}</span>
                  <span>Lapses {currentCard.lapses}</span>
                </div>
                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  Click card or press <kbd className="rounded border border-zinc-200 dark:border-zinc-700 px-1 py-0.5 text-[10px]">Space</kbd> to {revealed ? 'hide' : 'reveal'}
                </span>
              </div>
            </div>

            {!revealed ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-6 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Eye className="h-4 w-4" />
                  <span>Reveal Answer</span>
                  <kbd className="rounded border border-white/25 dark:border-zinc-950/20 px-1.5 py-0.5 font-mono text-[10px]">
                    Space
                  </kbd>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => handleRate('again')}
                  className="flex flex-col items-center justify-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3 py-2.5 text-center transition-colors hover:border-zinc-950 hover:bg-zinc-50 dark:hover:border-white dark:hover:bg-zinc-900"
                >
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded border border-zinc-200 dark:border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      1
                    </kbd>
                    <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                      Again
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {ratingPreviews.again.previewLabel}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('hard')}
                  className="flex flex-col items-center justify-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3 py-2.5 text-center transition-colors hover:border-zinc-950 hover:bg-zinc-50 dark:hover:border-white dark:hover:bg-zinc-900"
                >
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded border border-zinc-200 dark:border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      2
                    </kbd>
                    <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                      Hard
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {ratingPreviews.hard.previewLabel}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('good')}
                  className="flex flex-col items-center justify-center gap-1 rounded-lg bg-zinc-950 px-3 py-2.5 text-center text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded border border-white/25 dark:border-zinc-950/20 px-1.5 py-0.5 font-mono text-[10px] opacity-80">
                      3
                    </kbd>
                    <span className="text-xs font-semibold">Good</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-readout opacity-80">
                    {ratingPreviews.good.previewLabel}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('easy')}
                  className="flex flex-col items-center justify-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-3 py-2.5 text-center transition-colors hover:border-zinc-950 hover:bg-zinc-50 dark:hover:border-white dark:hover:bg-zinc-900"
                >
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded border border-zinc-200 dark:border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      4
                    </kbd>
                    <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                      Easy
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {ratingPreviews.easy.previewLabel}
                  </span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-950 dark:text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">
              {practiceAll ? 'Practice session complete' : 'All due cards reviewed'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              {totalReviewsInSession > 0
                ? `Completed ${totalReviewsInSession} review${totalReviewsInSession === 1 ? '' : 's'} with ${Math.round((goodOrEasyCount / totalReviewsInSession) * 100)}% recall (Good/Easy).`
                : nextScheduledCard
                  ? `You are caught up on ${deck.name}. Next card due ${formatDueStatus(nextScheduledCard, Date.now()).toLowerCase()}.`
                  : `You are caught up on ${deck.name}.`}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleRestartQueue(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Practice All Cards ({deck.cards.length})</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToEditor}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <PencilLine className="h-3.5 w-3.5" />
                <span>Add or Edit Cards</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
