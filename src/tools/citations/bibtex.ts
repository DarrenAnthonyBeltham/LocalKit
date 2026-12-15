import type { CitationSource } from './types';

function sanitizeBibtexText(value: string): string {
  return value.trim().replace(/[{}]/g, '');
}

function buildCiteKey(source: CitationSource, usedKeys: Set<string>): string {
  const firstAuthor = source.authors.find((a) => a.lastName.trim() || a.firstName.trim());
  const rawLast = (firstAuthor?.lastName || firstAuthor?.firstName || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const yearPart = (source.year || 'nd').replace(/[^0-9a-z]/gi, '').toLowerCase() || 'nd';
  const titleWord =
    (source.title
      .toLowerCase()
      .split(/\s+/)
      .find((w) => w.length > 2 && !['the', 'and', 'for', 'with'].includes(w)) || 'ref')
      .replace(/[^a-z0-9]/g, '') || 'ref';

  const base = `${rawLast || 'anon'}${yearPart}${titleWord}`;
  if (!usedKeys.has(base)) {
    usedKeys.add(base);
    return base;
  }
  let suffixIndex = 0;
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  while (suffixIndex < 26) {
    const candidate = `${base}${alphabet[suffixIndex]}`;
    if (!usedKeys.has(candidate)) {
      usedKeys.add(candidate);
      return candidate;
    }
    suffixIndex += 1;
  }
  const fallback = `${base}${usedKeys.size + 1}`;
  usedKeys.add(fallback);
  return fallback;
}

function formatBibtexAuthors(source: CitationSource): string {
  const clean = source.authors
    .map((a) => {
      const first = sanitizeBibtexText(a.firstName);
      const last = sanitizeBibtexText(a.lastName);
      if (last && first) return `${last}, ${first}`;
      return last || first;
    })
    .filter(Boolean);
  return clean.join(' and ');
}

function extractDoiAndUrl(raw: string): { doi: string; url: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { doi: '', url: '' };
  if (/^https?:\/\/(dx\.)?doi\.org\//i.test(trimmed)) {
    return {
      doi: trimmed.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''),
      url: trimmed,
    };
  }
  if (/^doi:\s*/i.test(trimmed)) {
    const doi = trimmed.replace(/^doi:\s*/i, '');
    return { doi, url: `https://doi.org/${doi}` };
  }
  if (/^10\.\d{4,9}\/\S+$/i.test(trimmed)) {
    return { doi: trimmed, url: `https://doi.org/${trimmed}` };
  }
  return { doi: '', url: trimmed };
}

export function formatBibtexEntry(source: CitationSource, usedKeys: Set<string>): string {
  const key = buildCiteKey(source, usedKeys);
  const entryType =
    source.sourceType === 'journal'
      ? 'article'
      : source.sourceType === 'book'
        ? 'book'
        : source.sourceType === 'conference'
          ? 'inproceedings'
          : 'misc';

  const fields: Array<[string, string]> = [];
  const authorLine = formatBibtexAuthors(source);
  if (authorLine) fields.push(['author', authorLine]);
  if (source.title.trim()) fields.push(['title', sanitizeBibtexText(source.title)]);

  if (source.sourceType === 'journal' && source.container.trim()) {
    fields.push(['journal', sanitizeBibtexText(source.container)]);
  } else if (source.sourceType === 'conference' && source.container.trim()) {
    fields.push(['booktitle', sanitizeBibtexText(source.container)]);
  } else if (source.sourceType === 'book' && source.container.trim()) {
    fields.push(['edition', sanitizeBibtexText(source.container)]);
  } else if (
    (source.sourceType === 'website' || source.sourceType === 'video') &&
    source.container.trim()
  ) {
    fields.push(['howpublished', sanitizeBibtexText(source.container)]);
  }

  if (source.year.trim()) fields.push(['year', sanitizeBibtexText(source.year)]);
  if (source.volume.trim()) fields.push(['volume', sanitizeBibtexText(source.volume)]);
  if (source.issue.trim()) fields.push(['number', sanitizeBibtexText(source.issue)]);
  if (source.pages.trim()) {
    fields.push(['pages', sanitizeBibtexText(source.pages).replace(/\s*-\s*/g, '--')]);
  }
  if (source.publisher.trim()) fields.push(['publisher', sanitizeBibtexText(source.publisher)]);

  const { doi, url } = extractDoiAndUrl(source.doiOrUrl);
  if (doi) fields.push(['doi', sanitizeBibtexText(doi)]);
  if (url) fields.push(['url', sanitizeBibtexText(url)]);

  if (source.accessDate.trim()) {
    const typeNote = source.sourceType === 'video' ? 'Video; ' : '';
    fields.push(['note', `${typeNote}Accessed: ${sanitizeBibtexText(source.accessDate)}`]);
  } else if (source.sourceType === 'video') {
    fields.push(['note', 'Video lecture']);
  }

  const formattedFields = fields.map(([field, value]) => `  ${field} = {${value}}`).join(',\n');
  return `@${entryType}{${key},\n${formattedFields}\n}`;
}

export function buildBibtexFile(sources: CitationSource[]): string {
  const usedKeys = new Set<string>();
  return sources.map((source) => formatBibtexEntry(source, usedKeys)).join('\n\n') + '\n';
}

export function downloadBibtexFile(sources: CitationSource[]): void {
  const bibContent = buildBibtexFile(sources);
  const bytes = new TextEncoder().encode(bibContent);
  const blob = new Blob([new Uint8Array(bytes)], {
    type: 'application/x-bibtex;charset=utf-8',
  });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = 'references.bib';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}
