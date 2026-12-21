export interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  countMode: 'grapheme' | 'utf16';
  words: number;
  lines: number;
  sentences: number;
  paragraphs: number;
  readingTimeMinutes: number;
}

export function getTextStats(text: string): TextStats {
  let characters = text.length;
  let charactersNoSpaces = text.replace(/\s+/g, '').length;
  let countMode: 'grapheme' | 'utf16' = 'utf16';

  const IntlWithSegmenter = Intl as unknown as {
    Segmenter?: new (
      locales?: string,
      options?: { granularity: 'grapheme' | 'word' | 'sentence' }
    ) => { segment(input: string): Iterable<{ segment: string }> };
  };

  if (typeof IntlWithSegmenter.Segmenter === 'function') {
    countMode = 'grapheme';
    const segmenter = new IntlWithSegmenter.Segmenter(undefined, { granularity: 'grapheme' });
    let total = 0;
    let noSpace = 0;
    for (const part of segmenter.segment(text)) {
      total += 1;
      if (!/^\s+$/.test(part.segment)) noSpace += 1;
    }
    characters = total;
    charactersNoSpaces = noSpace;
  }

  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length;
  const sentences = trimmed
    ? trimmed.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim().length > 0).length
    : 0;
  const paragraphs = trimmed
    ? trimmed.split(/(?:\r?\n){2,}/).filter((p) => p.trim().length > 0).length
    : 0;
  const readingTimeMinutes = words / 225;

  return {
    characters,
    charactersNoSpaces,
    countMode,
    words,
    lines,
    sentences,
    paragraphs,
    readingTimeMinutes,
  };
}

export type CaseKind =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'snake'
  | 'kebab'
  | 'constant';

function splitWords(input: string): string[] {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function convertCase(input: string, kind: CaseKind): string {
  switch (kind) {
    case 'upper':
      return input.toUpperCase();
    case 'lower':
      return input.toLowerCase();
    case 'title':
      return input
        .toLowerCase()
        .replace(/\b([a-z])/g, (ch) => ch.toUpperCase());
    case 'sentence':
      return input
        .toLowerCase()
        .replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (seg) => seg.toUpperCase());
    case 'camel': {
      const words = splitWords(input.toLowerCase());
      return words
        .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('');
    }
    case 'snake':
      return splitWords(input).map((w) => w.toLowerCase()).join('_');
    case 'kebab':
      return splitWords(input).map((w) => w.toLowerCase()).join('-');
    case 'constant':
      return splitWords(input).map((w) => w.toUpperCase()).join('_');
  }
}

export type SortKind = 'az' | 'za' | 'numeric' | 'length' | 'reverse';

export function sortLines(input: string, kind: SortKind): string {
  const lines = input.split(/\r\n|\r|\n/);
  if (kind === 'reverse') return [...lines].reverse().join('\n');
  if (kind === 'az') return [...lines].sort((a, b) => a.localeCompare(b)).join('\n');
  if (kind === 'za') return [...lines].sort((a, b) => b.localeCompare(a)).join('\n');
  if (kind === 'length') return [...lines].sort((a, b) => a.length - b.length).join('\n');
  return [...lines]
    .sort((a, b) => {
      const na = parseFloat(a.trim());
      const nb = parseFloat(b.trim());
      const fa = Number.isFinite(na) ? na : Number.POSITIVE_INFINITY;
      const fb = Number.isFinite(nb) ? nb : Number.POSITIVE_INFINITY;
      return fa - fb;
    })
    .join('\n');
}

export function dedupeLines(input: string, caseSensitive: boolean): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of input.split(/\r\n|\r|\n/)) {
    const key = caseSensitive ? line : line.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(line);
    }
  }
  return out.join('\n');
}

export function trimAndCleanLines(input: string, removeEmpty: boolean): string {
  const lines = input.split(/\r\n|\r|\n/).map((line) => line.trim());
  return (removeEmpty ? lines.filter((line) => line.length > 0) : lines).join('\n');
}

export function addLineNumbers(input: string): string {
  return input
    .split(/\r\n|\r|\n/)
    .map((line, i) => `${i + 1}. ${line}`)
    .join('\n');
}

export function normalizeWhitespace(input: string): string {
  return input
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n');
}

export function findAndReplacePlain(
  input: string,
  findText: string,
  replaceText: string,
  caseSensitive: boolean
): string {
  if (!findText) return input;
  if (caseSensitive) {
    return input.split(findText).join(replaceText);
  }
  const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return input.replace(new RegExp(escaped, 'gi'), () => replaceText);
}

export type DiffOpType = 'equal' | 'add' | 'remove';

export interface DiffEntry {
  type: DiffOpType;
  line: string;
}

export interface DiffResult {
  entries: DiffEntry[];
  added: number;
  removed: number;
  truncated: boolean;
}

export const MAX_DIFF_LINES = 400;

export function diffLines(leftText: string, rightText: string): DiffResult {
  const leftAll = leftText.length === 0 ? [] : leftText.split(/\r\n|\r|\n/);
  const rightAll = rightText.length === 0 ? [] : rightText.split(/\r\n|\r|\n/);
  const truncated = leftAll.length > MAX_DIFF_LINES || rightAll.length > MAX_DIFF_LINES;
  const a = leftAll.slice(0, MAX_DIFF_LINES);
  const b = rightAll.slice(0, MAX_DIFF_LINES);

  const m = a.length;
  const n = b.length;
  const stride = n + 1;
  const dp = new Uint32Array((m + 1) * stride);

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * stride + j];
        const right = dp[i * stride + (j + 1)];
        dp[i * stride + j] = down >= right ? down : right;
      }
    }
  }

  const entries: DiffEntry[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      entries.push({ type: 'equal', line: a[i] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      entries.push({ type: 'remove', line: a[i] });
      removed += 1;
      i += 1;
    } else {
      entries.push({ type: 'add', line: b[j] });
      added += 1;
      j += 1;
    }
  }
  while (i < m) {
    entries.push({ type: 'remove', line: a[i] });
    removed += 1;
    i += 1;
  }
  while (j < n) {
    entries.push({ type: 'add', line: b[j] });
    added += 1;
    j += 1;
  }

  return { entries, added, removed, truncated };
}
