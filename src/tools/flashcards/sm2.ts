import type { Flashcard, FlashcardRating } from './types';

export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;
export const MIN_EASE_FACTOR = 1.3;
export const AGAIN_DELAY_MINUTES = 10;

const RATING_QUALITY: Record<FlashcardRating, number> = {
  again: 2,
  hard: 3,
  good: 4,
  easy: 5,
};

export interface Sm2ReviewOutcome {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextDueAt: number;
  previewLabel: string;
}

export function formatIntervalDays(days: number): string {
  if (days <= 0) {
    return `${AGAIN_DELAY_MINUTES}m`;
  }
  if (days < 14) {
    return `${days}d`;
  }
  if (days < 30) {
    const weeks = Math.round((days / 7) * 10) / 10;
    return `${weeks}w`;
  }
  if (days < 365) {
    const months = Math.round((days / 30) * 10) / 10;
    return `${months}mo`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${years}y`;
}

export function computeSm2Review(
  card: Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions' | 'lapses'>,
  rating: FlashcardRating,
  now = Date.now()
): Sm2ReviewOutcome {
  const q = RATING_QUALITY[rating];
  const baseEase = Math.max(MIN_EASE_FACTOR, card.easeFactor || 2.5);
  const delta = 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
  const nextEase = Math.max(
    MIN_EASE_FACTOR,
    Math.round((baseEase + delta) * 100) / 100
  );

  if (q < 3) {
    const nextDueAt = now + AGAIN_DELAY_MINUTES * MINUTE_MS;
    return {
      easeFactor: nextEase,
      intervalDays: 0,
      repetitions: 0,
      lapses: card.lapses + 1,
      nextDueAt,
      previewLabel: `${AGAIN_DELAY_MINUTES}m`,
    };
  }

  let intervalDays: number;
  const repetitions = card.repetitions + 1;

  if (rating === 'hard') {
    if (card.repetitions === 0) {
      intervalDays = 1;
    } else if (card.repetitions === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.max(card.intervalDays + 1, Math.round(card.intervalDays * 1.2));
    }
  } else if (rating === 'good') {
    if (card.repetitions === 0) {
      intervalDays = 1;
    } else if (card.repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(
        card.intervalDays + 1,
        Math.round(card.intervalDays * nextEase)
      );
    }
  } else {
    if (card.repetitions === 0) {
      intervalDays = 4;
    } else if (card.repetitions === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(
        card.intervalDays + 2,
        Math.round(card.intervalDays * nextEase * 1.3)
      );
    }
  }

  const nextDueAt = now + intervalDays * DAY_MS;

  return {
    easeFactor: nextEase,
    intervalDays,
    repetitions,
    lapses: card.lapses,
    nextDueAt,
    previewLabel: formatIntervalDays(intervalDays),
  };
}

export function applySm2Review(
  card: Flashcard,
  rating: FlashcardRating,
  now = Date.now()
): Flashcard {
  const outcome = computeSm2Review(card, rating, now);
  const isoNow = new Date(now).toISOString();

  return {
    ...card,
    easeFactor: outcome.easeFactor,
    intervalDays: outcome.intervalDays,
    repetitions: outcome.repetitions,
    lapses: outcome.lapses,
    nextDueAt: outcome.nextDueAt,
    lastReviewedAt: now,
    updatedAt: isoNow,
  };
}

export function getRatingPreviews(
  card: Flashcard,
  now = Date.now()
): Record<FlashcardRating, Sm2ReviewOutcome> {
  return {
    again: computeSm2Review(card, 'again', now),
    hard: computeSm2Review(card, 'hard', now),
    good: computeSm2Review(card, 'good', now),
    easy: computeSm2Review(card, 'easy', now),
  };
}

export function formatDueStatus(card: Flashcard, now = Date.now()): string {
  if (card.lastReviewedAt === null && card.repetitions === 0 && card.lapses === 0) {
    return 'New';
  }
  const diffMs = card.nextDueAt - now;
  if (diffMs <= 0) {
    return 'Due now';
  }
  if (diffMs < DAY_MS) {
    const mins = Math.max(1, Math.round(diffMs / MINUTE_MS));
    if (mins < 60) {
      return `In ${mins}m`;
    }
    const hrs = Math.round(mins / 60);
    return `In ${hrs}h`;
  }
  const days = Math.max(1, Math.round(diffMs / DAY_MS));
  return `In ${formatIntervalDays(days)}`;
}
