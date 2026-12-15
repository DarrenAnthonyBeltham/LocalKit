import { createFlashcard, type Flashcard, type FlashcardDeck } from './types';

export interface ParsedCardDraft {
  front: string;
  back: string;
  tags: string[];
}

export interface AnkiImportResult {
  cards: Flashcard[];
  deckNameHint: string | null;
  skippedRows: number;
}

function stripSimpleHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseBulkPipeText(text: string): ParsedCardDraft[] {
  const lines = text.split(/\r?\n/);
  const drafts: ParsedCardDraft[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    let front = '';
    let back = '';
    let tags: string[] = [];

    const pipeIndex = trimmed.indexOf('|');
    if (pipeIndex !== -1) {
      front = trimmed.slice(0, pipeIndex).trim();
      const rest = trimmed.slice(pipeIndex + 1);
      const secondPipe = rest.indexOf('|');
      if (secondPipe !== -1) {
        back = rest.slice(0, secondPipe).trim();
        tags = rest
          .slice(secondPipe + 1)
          .split(/[,\s]+/)
          .map((t) => t.trim())
          .filter(Boolean);
      } else {
        back = rest.trim();
      }
    } else if (trimmed.includes('\t')) {
      const parts = trimmed.split('\t');
      front = (parts[0] ?? '').trim();
      back = (parts[1] ?? '').trim();
      if (parts[2]) {
        tags = parts[2]
          .split(/[,\s]+/)
          .map((t) => t.trim())
          .filter(Boolean);
      }
    }

    if (front && back) {
      drafts.push({ front, back, tags });
    }
  }

  return drafts;
}

function parseDelimitedRows(content: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];

    if (inQuotes) {
      if (char === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }

    if (char === delimiter) {
      row.push(field);
      field = '';
      continue;
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && content[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += char;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function resolveAnkiSeparator(directiveValue: string): string {
  const lower = directiveValue.trim().toLowerCase();
  if (lower === 'tab' || lower === '\\t') return '\t';
  if (lower === 'comma' || lower === ',') return ',';
  if (lower === 'semicolon' || lower === ';') return ';';
  if (lower === 'pipe' || lower === '|') return '|';
  if (lower === 'space') return ' ';
  return directiveValue.trim().slice(0, 1) || '\t';
}

function detectDelimiter(sampleLines: string[], filename: string): string {
  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith('.tsv')) return '\t';

  let tabs = 0;
  let commas = 0;
  let semicolons = 0;
  let pipes = 0;

  for (const line of sampleLines.slice(0, 10)) {
    if (line.includes('\t')) tabs += 1;
    if (line.includes(',')) commas += 1;
    if (line.includes(';')) semicolons += 1;
    if (line.includes('|')) pipes += 1;
  }

  if (tabs > 0 && tabs >= commas) return '\t';
  if (lowerName.endsWith('.csv') && commas > 0) return ',';
  if (commas >= semicolons && commas >= pipes && commas > 0) return ',';
  if (semicolons > commas && semicolons >= pipes) return ';';
  if (pipes > 0) return '|';
  return lowerName.endsWith('.csv') ? ',' : '\t';
}

function isHeaderRow(firstCell: string, secondCell: string): boolean {
  const f = firstCell.trim().toLowerCase();
  const s = secondCell.trim().toLowerCase();
  const frontHeaders = new Set(['front', 'question', 'prompt', 'term', 'word']);
  const backHeaders = new Set(['back', 'answer', 'definition', 'meaning', 'response']);
  return frontHeaders.has(f) && backHeaders.has(s);
}

export function parseAnkiImportFile(rawText: string, filename = 'deck.tsv'): AnkiImportResult {
  const cleanedText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanedText.split(/\r?\n/);

  let explicitDelimiter: string | null = null;
  let htmlMode = false;
  let deckNameHint: string | null = null;
  const bodyLines: string[] = [];

  for (const line of lines) {
    if (bodyLines.length === 0 && line.startsWith('#')) {
      const lower = line.toLowerCase();
      if (lower.startsWith('#separator:')) {
        explicitDelimiter = resolveAnkiSeparator(line.slice('#separator:'.length));
      } else if (lower.startsWith('#html:')) {
        htmlMode = line.slice('#html:'.length).trim().toLowerCase() === 'true';
      } else if (lower.startsWith('#deck:')) {
        const parsedName = line.slice('#deck:'.length).trim();
        if (parsedName) {
          deckNameHint = parsedName;
        }
      }
      continue;
    }
    bodyLines.push(line);
  }

  const bodyContent = bodyLines.join('\n').trim();
  if (!bodyContent) {
    return { cards: [], deckNameHint, skippedRows: 0 };
  }

  const delimiter = explicitDelimiter ?? detectDelimiter(bodyLines.filter((l) => l.trim().length > 0), filename);
  const rows = parseDelimitedRows(bodyContent, delimiter);

  const cards: Flashcard[] = [];
  let skippedRows = 0;
  const baseNow = Date.now();

  rows.forEach((cols, idx) => {
    const rawFront = cols[0] ?? '';
    const rawBack = cols[1] ?? '';
    if (!rawFront.trim() && !rawBack.trim()) {
      return;
    }

    const front = htmlMode || /<[a-z][\s\S]*>/i.test(rawFront) ? stripSimpleHtml(rawFront) : rawFront.trim();
    const back = htmlMode || /<[a-z][\s\S]*>/i.test(rawBack) ? stripSimpleHtml(rawBack) : rawBack.trim();

    if (idx === 0 && isHeaderRow(front, back)) {
      return;
    }

    if (!front || !back) {
      skippedRows += 1;
      return;
    }

    const rawTags = cols[2] ?? '';
    const tags = rawTags
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);

    cards.push(createFlashcard(front, back, tags, baseNow + idx));
  });

  return { cards, deckNameHint, skippedRows };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeTsvCell(value: string): string {
  const normalized = value.replace(/\t/g, '  ').replace(/\r\n/g, '<br>').replace(/\n/g, '<br>');
  if (normalized.includes('"')) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function sanitizeFilenameSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'flashcards-deck';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDeckAsAnkiTsv(deck: FlashcardDeck): void {
  const lines: string[] = [
    '#separator:tab',
    '#html:true',
    `#deck:${deck.name.replace(/[\r\n]+/g, ' ')}`,
  ];

  for (const card of deck.cards) {
    const front = escapeTsvCell(card.front);
    const back = escapeTsvCell(card.back);
    const tags = escapeTsvCell(card.tags.join(' '));
    lines.push([front, back, tags].join('\t'));
  }

  const content = lines.join('\n');
  const bytes = new TextEncoder().encode(content);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'text/tab-separated-values;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilenameSlug(deck.name)}-anki.tsv`);
}

export function exportDeckAsAnkiCsv(deck: FlashcardDeck): void {
  const lines: string[] = ['Front,Back,Tags'];

  for (const card of deck.cards) {
    lines.push(
      [
        escapeCsvCell(card.front),
        escapeCsvCell(card.back),
        escapeCsvCell(card.tags.join(' ')),
      ].join(',')
    );
  }

  const content = lines.join('\r\n');
  const bytes = new TextEncoder().encode(content);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilenameSlug(deck.name)}-anki.csv`);
}
