export const FREE_DECK_LIMIT = 2;

export const SAMPLE_CS_DECK_NAME = 'CS Algorithms & Data Structures';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export type FlashcardMode = 'study' | 'editor';

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  tags: string[];
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextDueAt: number;
  lastReviewedAt: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardDeck {
  id: string;
  name: string;
  description: string;
  cards: Flashcard[];
  createdAt: string;
  updatedAt: string;
}

export function createId(prefix = 'fc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createFlashcard(
  front: string,
  back: string,
  tags: string[] = [],
  now = Date.now()
): Flashcard {
  const iso = new Date(now).toISOString();
  return {
    id: createId('card'),
    front: front.trim(),
    back: back.trim(),
    tags: tags.map((tag) => tag.trim()).filter(Boolean),
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    nextDueAt: now,
    lastReviewedAt: null,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function createDeck(
  name: string,
  description = '',
  cards: Flashcard[] = [],
  now = Date.now()
): FlashcardDeck {
  const iso = new Date(now).toISOString();
  return {
    id: createId('deck'),
    name: name.trim() || 'Untitled Deck',
    description: description.trim(),
    cards,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function isCardDue(card: Flashcard, now = Date.now()): boolean {
  return card.nextDueAt <= now;
}

export function normalizeFlashcard(raw: unknown, fallbackNow = Date.now()): Flashcard | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const front = typeof obj.front === 'string' ? obj.front.trim() : '';
  const back = typeof obj.back === 'string' ? obj.back.trim() : '';
  if (!front || !back) return null;

  const isoNow = new Date(fallbackNow).toISOString();
  const rawEase = typeof obj.easeFactor === 'number' && Number.isFinite(obj.easeFactor) ? obj.easeFactor : 2.5;
  const rawInterval =
    typeof obj.intervalDays === 'number' && Number.isFinite(obj.intervalDays) && obj.intervalDays >= 0
      ? obj.intervalDays
      : 0;
  const rawReps =
    typeof obj.repetitions === 'number' && Number.isFinite(obj.repetitions) && obj.repetitions >= 0
      ? Math.floor(obj.repetitions)
      : 0;
  const rawLapses =
    typeof obj.lapses === 'number' && Number.isFinite(obj.lapses) && obj.lapses >= 0
      ? Math.floor(obj.lapses)
      : 0;
  const nextDueAt =
    typeof obj.nextDueAt === 'number' && Number.isFinite(obj.nextDueAt) ? obj.nextDueAt : fallbackNow;
  const lastReviewedAt =
    typeof obj.lastReviewedAt === 'number' && Number.isFinite(obj.lastReviewedAt)
      ? obj.lastReviewedAt
      : null;

  const tags = Array.isArray(obj.tags)
    ? obj.tags.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId('card'),
    front,
    back,
    tags,
    easeFactor: Math.max(1.3, Math.round(rawEase * 100) / 100),
    intervalDays: rawInterval,
    repetitions: rawReps,
    lapses: rawLapses,
    nextDueAt,
    lastReviewedAt,
    createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : isoNow,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : isoNow,
  };
}

export function normalizeDeck(raw: unknown, fallbackId: string, fallbackName = 'Untitled Deck'): FlashcardDeck {
  const now = Date.now();
  const isoNow = new Date(now).toISOString();
  if (!raw || typeof raw !== 'object') {
    return {
      id: fallbackId,
      name: fallbackName,
      description: '',
      cards: [],
      createdAt: isoNow,
      updatedAt: isoNow,
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawCards = Array.isArray(obj.cards) ? obj.cards : [];
  const cards = rawCards
    .map((item) => normalizeFlashcard(item, now))
    .filter((item): item is Flashcard => item !== null);

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : fallbackId,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallbackName,
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    cards,
    createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : isoNow,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : isoNow,
  };
}

export function createSampleCsDeck(now = Date.now()): FlashcardDeck {
  const pairs: Array<[string, string, string[]]> = [
    [
      'What is the time and space complexity of Binary Search on a sorted array?',
      'Time: O(log n) worst/average, O(1) best. Space: O(1) iterative, O(log n) recursive call stack.',
      ['searching', 'complexity'],
    ],
    [
      'When does Dijkstra’s shortest-path algorithm fail, and which algorithm replaces it?',
      'Dijkstra fails when graphs contain negative-weight edges because greedy relaxation assumes path weights only increase. Use Bellman-Ford (O(VE)) instead.',
      ['graphs', 'shortest-path'],
    ],
    [
      'What is Kahn’s algorithm used for, and what does a leftover non-zero node count indicate?',
      'Kahn’s algorithm computes a Topological Sort of a Directed Acyclic Graph (DAG) in O(V + E) using in-degrees. If fewer than V nodes are processed, the graph contains a cycle.',
      ['graphs', 'dag'],
    ],
    [
      'How do you detect a cycle in a singly linked list in O(1) extra space?',
      'Floyd’s Tortoise and Hare (two pointers moving 1 step and 2 steps). If they meet, a cycle exists; resetting one pointer to head and moving both 1 step locates the cycle entry.',
      ['linked-list', 'two-pointers'],
    ],
    [
      'What are the two core optimizations of Disjoint Set Union (Union-Find)?',
      'Path Compression during find() and Union by Rank/Size during union(), giving amortized O(α(n)) ≈ O(1) inverse-Ackermann time per operation.',
      ['trees', 'union-find'],
    ],
    [
      'Compare Merge Sort vs Quicksort on worst-case time, auxiliary space, and stability.',
      'Merge Sort: O(n log n) guaranteed, O(n) auxiliary space, stable. Quicksort: O(n log n) average / O(n²) worst-case, O(log n) stack space, unstable.',
      ['sorting'],
    ],
    [
      'What invariant defines a Min-Heap, and what are the complexities of push and pop?',
      'Every parent node is <= its children in a complete binary tree backed by an array. Push (sift-up) and Pop (sift-down) both take O(log n); peek takes O(1); heapify takes O(n).',
      ['heaps', 'priority-queue'],
    ],
    [
      'What two properties must a problem satisfy to be solved with Dynamic Programming?',
      '1) Optimal Substructure (optimal solution builds from optimal subproblem solutions) and 2) Overlapping Subproblems (same subproblems recur and can be memoized/tabulated).',
      ['dynamic-programming'],
    ],
    [
      'What is the space and lookup time complexity of a Trie (Prefix Tree) for strings of length L over alphabet Σ?',
      'Lookup, insert, and prefix search run in O(L) time independent of dictionary size. Worst-case space is O(N · L · |Σ|) without compressed radix edges.',
      ['strings', 'trees'],
    ],
    [
      'Why does A* search guarantee an optimal shortest path only when its heuristic h(n) is admissible?',
      'An admissible heuristic never overestimates the true remaining cost to the goal (h(n) <= h*(n)), ensuring f(n) = g(n) + h(n) never prunes the true shortest path before expanding the goal.',
      ['graphs', 'heuristics'],
    ],
    [
      'What are the three cases of the Master Theorem for T(n) = aT(n/b) + f(n)?',
      'Let c_crit = log_b(a). Case 1: f(n) = O(n^(c_crit - ε)) => Θ(n^c_crit). Case 2: f(n) = Θ(n^c_crit log^k n) => Θ(n^c_crit log^(k+1) n). Case 3: f(n) = Ω(n^(c_crit + ε)) with regularity => Θ(f(n)).',
      ['recurrences', 'complexity'],
    ],
    [
      'What is the difference between BFS and DFS for unweighted shortest paths and memory usage?',
      'BFS explores level-by-level via a queue and guarantees shortest paths in unweighted graphs using O(V) frontier memory; DFS uses a stack/recursion with O(h) depth memory and does not guarantee shortest paths.',
      ['graphs', 'traversal'],
    ],
  ];

  const cards = pairs.map(([front, back, tags], index) =>
    createFlashcard(front, back, tags, now + index)
  );

  return createDeck(
    SAMPLE_CS_DECK_NAME,
    'Core computer science algorithms, asymptotic complexity, graph theory, and data structure invariants.',
    cards,
    now
  );
}
