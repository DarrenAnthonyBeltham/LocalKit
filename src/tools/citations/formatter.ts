import type {
  AuthorName,
  CitationSegment,
  CitationSource,
  CitationStyle,
  FormattedCitation,
  SortOrder,
} from './types';

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan.',
  'Feb.',
  'Mar.',
  'Apr.',
  'May',
  'June',
  'July',
  'Aug.',
  'Sept.',
  'Oct.',
  'Nov.',
  'Dec.',
];

interface CleanAuthor {
  first: string;
  last: string;
}

function getCleanAuthors(authors: AuthorName[]): CleanAuthor[] {
  return authors
    .map((a) => ({
      first: a.firstName.trim(),
      last: a.lastName.trim(),
    }))
    .filter((a) => a.first.length > 0 || a.last.length > 0);
}

function toInitials(firstName: string): string {
  const parts = firstName
    .trim()
    .split(/[\s.-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  return parts.map((part) => `${part[0].toUpperCase()}.`).join(' ');
}

function toCompactInitials(firstName: string): string {
  const parts = firstName
    .trim()
    .split(/[\s.-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  return parts.map((part) => `${part[0].toUpperCase()}.`).join('');
}

function formatAuthorInvertedFull(author: CleanAuthor): string {
  if (author.last && author.first) return `${author.last}, ${author.first}`;
  return author.last || author.first;
}

function formatAuthorNaturalFull(author: CleanAuthor): string {
  if (author.first && author.last) return `${author.first} ${author.last}`;
  return author.last || author.first;
}

function formatAuthorApa(author: CleanAuthor): string {
  const initials = toInitials(author.first);
  if (author.last && initials) return `${author.last}, ${initials}`;
  return author.last || author.first;
}

function formatAuthorHarvard(author: CleanAuthor): string {
  const initials = toCompactInitials(author.first);
  if (author.last && initials) return `${author.last}, ${initials}`;
  return author.last || author.first;
}

function formatAuthorsListApa(authors: CleanAuthor[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return formatAuthorApa(authors[0]);
  if (authors.length === 2) {
    return `${formatAuthorApa(authors[0])}, & ${formatAuthorApa(authors[1])}`;
  }
  if (authors.length <= 20) {
    const leading = authors.slice(0, -1).map(formatAuthorApa).join(', ');
    return `${leading}, & ${formatAuthorApa(authors[authors.length - 1])}`;
  }
  const firstNineteen = authors.slice(0, 19).map(formatAuthorApa).join(', ');
  return `${firstNineteen}, . . . ${formatAuthorApa(authors[authors.length - 1])}`;
}

function formatAuthorsListMla(authors: CleanAuthor[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return formatAuthorInvertedFull(authors[0]);
  if (authors.length === 2) {
    return `${formatAuthorInvertedFull(authors[0])}, and ${formatAuthorNaturalFull(authors[1])}`;
  }
  return `${formatAuthorInvertedFull(authors[0])}, et al.`;
}

function formatAuthorsListHarvard(authors: CleanAuthor[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return formatAuthorHarvard(authors[0]);
  if (authors.length === 2) {
    return `${formatAuthorHarvard(authors[0])} and ${formatAuthorHarvard(authors[1])}`;
  }
  if (authors.length === 3) {
    return `${formatAuthorHarvard(authors[0])}, ${formatAuthorHarvard(authors[1])} and ${formatAuthorHarvard(authors[2])}`;
  }
  return `${formatAuthorHarvard(authors[0])} et al.`;
}

function formatAuthorsListChicago(authors: CleanAuthor[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return formatAuthorInvertedFull(authors[0]);
  if (authors.length === 2) {
    return `${formatAuthorInvertedFull(authors[0])}, and ${formatAuthorNaturalFull(authors[1])}`;
  }
  if (authors.length === 3) {
    return `${formatAuthorInvertedFull(authors[0])}, ${formatAuthorNaturalFull(authors[1])}, and ${formatAuthorNaturalFull(authors[2])}`;
  }
  return `${formatAuthorInvertedFull(authors[0])}, et al.`;
}

function parseIsoDateParts(rawDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatAccessDate(rawDate: string, style: CitationStyle): string {
  const trimmed = rawDate.trim();
  if (!trimmed) return '';
  const parts = parseIsoDateParts(trimmed);
  if (!parts) return trimmed;
  if (style === 'mla') {
    return `${parts.day} ${SHORT_MONTHS[parts.month - 1]} ${parts.year}`;
  }
  if (style === 'harvard') {
    return `${parts.day} ${FULL_MONTHS[parts.month - 1]} ${parts.year}`;
  }
  return `${FULL_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

function normalizeDoiOrUrl(raw: string): { isDoi: boolean; doi: string; url: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { isDoi: false, doi: '', url: '' };

  if (/^https?:\/\/(dx\.)?doi\.org\//i.test(trimmed)) {
    const doi = trimmed.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    return { isDoi: true, doi, url: `https://doi.org/${doi}` };
  }

  if (/^doi:\s*/i.test(trimmed)) {
    const doi = trimmed.replace(/^doi:\s*/i, '');
    return { isDoi: true, doi, url: `https://doi.org/${doi}` };
  }

  if (/^10\.\d{4,9}\/\S+$/i.test(trimmed)) {
    return { isDoi: true, doi: trimmed, url: `https://doi.org/${trimmed}` };
  }

  return { isDoi: false, doi: '', url: trimmed };
}

function ensurePeriodSuffix(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function endsWithSentencePunctuation(text: string): boolean {
  return /[.!?]["'”’]?$/.test(text.trim());
}

function mergeSegments(segments: CitationSegment[]): CitationSegment[] {
  const out: CitationSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const isItalic = Boolean(seg.italic);
    const prev = out[out.length - 1];
    if (prev && Boolean(prev.italic) === isItalic) {
      prev.text += seg.text;
    } else {
      out.push(isItalic ? { text: seg.text, italic: true } : { text: seg.text });
    }
  }
  return out;
}

function segmentsToPlain(segments: CitationSegment[]): string {
  return segments.map((s) => s.text).join('').trim();
}

function shortTitleForInText(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Untitled';
  const slice = words.slice(0, 4).join(' ');
  return words.length > 4 ? `${slice}...` : slice;
}

function formatInTextSegments(
  source: CitationSource,
  authors: CleanAuthor[],
  style: CitationStyle
): CitationSegment[] {
  const year = source.year.trim() || 'n.d.';
  const titleText = source.title.trim() || 'Untitled';
  const primaryLast = authors[0] ? authors[0].last || authors[0].first : '';
  const secondaryLast = authors[1] ? authors[1].last || authors[1].first : '';

  if (authors.length === 0) {
    const shortTitle = shortTitleForInText(titleText);
    const isItalicTitle = source.sourceType === 'book' || source.sourceType === 'video';
    if (style === 'mla') {
      return isItalicTitle
        ? [{ text: '(' }, { text: shortTitle, italic: true }, { text: ')' }]
        : [{ text: `("${shortTitle}")` }];
    }
    if (style === 'chicago') {
      return isItalicTitle
        ? [{ text: '(' }, { text: shortTitle, italic: true }, { text: ` ${year})` }]
        : [{ text: `("${shortTitle}" ${year})` }];
    }
    return isItalicTitle
      ? [{ text: '(' }, { text: shortTitle, italic: true }, { text: `, ${year})` }]
      : [{ text: `("${shortTitle}", ${year})` }];
  }

  if (style === 'apa') {
    if (authors.length === 1) return [{ text: `(${primaryLast}, ${year})` }];
    if (authors.length === 2) return [{ text: `(${primaryLast} & ${secondaryLast}, ${year})` }];
    return [{ text: `(${primaryLast} et al., ${year})` }];
  }

  if (style === 'mla') {
    if (authors.length === 1) return [{ text: `(${primaryLast})` }];
    if (authors.length === 2) return [{ text: `(${primaryLast} and ${secondaryLast})` }];
    return [{ text: `(${primaryLast} et al.)` }];
  }

  if (style === 'harvard') {
    if (authors.length === 1) return [{ text: `(${primaryLast}, ${year})` }];
    if (authors.length === 2) return [{ text: `(${primaryLast} and ${secondaryLast}, ${year})` }];
    return [{ text: `(${primaryLast} et al., ${year})` }];
  }

  if (authors.length === 1) return [{ text: `(${primaryLast} ${year})` }];
  if (authors.length === 2) return [{ text: `(${primaryLast} and ${secondaryLast} ${year})` }];
  return [{ text: `(${primaryLast} et al. ${year})` }];
}

function formatApaBibliography(source: CitationSource, authors: CleanAuthor[]): CitationSegment[] {
  const segs: CitationSegment[] = [];
  const authorText = formatAuthorsListApa(authors);
  const year = source.year.trim() || 'n.d.';
  const title = source.title.trim() || 'Untitled source';
  const container = source.container.trim();
  const volume = source.volume.trim();
  const issue = source.issue.trim();
  const pages = source.pages.trim();
  const publisher = source.publisher.trim();
  const link = normalizeDoiOrUrl(source.doiOrUrl);
  const accessDate = formatAccessDate(source.accessDate, 'apa');

  if (authorText) {
    segs.push({ text: `${ensurePeriodSuffix(authorText)} (${year}). ` });
  } else {
    if (source.sourceType === 'book' || source.sourceType === 'website' || source.sourceType === 'video') {
      segs.push({ text: title, italic: true });
      segs.push({ text: `${endsWithSentencePunctuation(title) ? '' : '.'} (${year}). ` });
    } else {
      segs.push({ text: `${ensurePeriodSuffix(title)} (${year}). ` });
    }
  }

  if (source.sourceType === 'journal') {
    if (authorText) {
      segs.push({ text: `${ensurePeriodSuffix(title)} ` });
    }
    if (container) {
      segs.push({ text: container, italic: true });
      if (volume) {
        segs.push({ text: ', ' });
        segs.push({ text: volume, italic: true });
        if (issue) {
          segs.push({ text: `(${issue})` });
        }
      }
      if (pages) {
        segs.push({ text: `, ${pages}` });
      }
      segs.push({ text: '.' });
    } else if (pages) {
      segs.push({ text: `pp. ${pages}.` });
    }
    if (link.url) {
      segs.push({ text: ` ${link.url}` });
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'book') {
    if (authorText) {
      segs.push({ text: title, italic: true });
      if (container) {
        segs.push({ text: ` (${container})` });
      }
      segs.push({ text: endsWithSentencePunctuation(title) && !container ? ' ' : '. ' });
    }
    if (publisher) {
      segs.push({ text: `${ensurePeriodSuffix(publisher)}` });
    }
    if (link.url) {
      segs.push({ text: `${publisher ? ' ' : ''}${link.url}` });
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'conference') {
    if (authorText) {
      segs.push({ text: `${ensurePeriodSuffix(title)} ` });
    }
    if (container) {
      segs.push({ text: 'In ' });
      segs.push({ text: container, italic: true });
      if (pages) {
        segs.push({ text: ` (pp. ${pages})` });
      }
      segs.push({ text: '.' });
    } else if (pages) {
      segs.push({ text: `(pp. ${pages}).` });
    }
    if (publisher) {
      segs.push({ text: ` ${ensurePeriodSuffix(publisher)}` });
    }
    if (link.url) {
      segs.push({ text: ` ${link.url}` });
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'video') {
    if (authorText) {
      segs.push({ text: title, italic: true });
      segs.push({ text: ' [Video]. ' });
    }
    if (container) {
      segs.push({ text: `${ensurePeriodSuffix(container)} ` });
    } else if (publisher) {
      segs.push({ text: `${ensurePeriodSuffix(publisher)} ` });
    }
    if (link.url) {
      segs.push({ text: link.url });
    }
    return mergeSegments(segs);
  }

  if (authorText) {
    segs.push({ text: title, italic: true });
    segs.push({ text: endsWithSentencePunctuation(title) ? ' ' : '. ' });
  }
  if (container) {
    segs.push({ text: `${ensurePeriodSuffix(container)} ` });
  } else if (publisher) {
    segs.push({ text: `${ensurePeriodSuffix(publisher)} ` });
  }
  if (accessDate && link.url) {
    segs.push({ text: `Retrieved ${accessDate}, from ${link.url}` });
  } else if (link.url) {
    segs.push({ text: link.url });
  }
  return mergeSegments(segs);
}

function formatMlaBibliography(source: CitationSource, authors: CleanAuthor[]): CitationSegment[] {
  const segs: CitationSegment[] = [];
  const authorText = formatAuthorsListMla(authors);
  const year = source.year.trim();
  const title = source.title.trim() || 'Untitled source';
  const container = source.container.trim();
  const volume = source.volume.trim();
  const issue = source.issue.trim();
  const pages = source.pages.trim();
  const publisher = source.publisher.trim();
  const link = normalizeDoiOrUrl(source.doiOrUrl);
  const accessDate = formatAccessDate(source.accessDate, 'mla');

  if (authorText) {
    segs.push({ text: `${ensurePeriodSuffix(authorText)} ` });
  }

  if (source.sourceType === 'book') {
    segs.push({ text: title, italic: true });
    const rest: string[] = [];
    if (container) rest.push(container);
    if (publisher) rest.push(publisher);
    if (year) rest.push(year);
    if (rest.length > 0) {
      segs.push({ text: `. ${rest.join(', ')}.` });
    } else {
      segs.push({ text: endsWithSentencePunctuation(title) ? '' : '.' });
    }
    if (link.url) {
      segs.push({ text: ` ${ensurePeriodSuffix(link.url)}` });
    }
    return mergeSegments(segs);
  }

  const titlePunct = endsWithSentencePunctuation(title) ? '' : '.';
  segs.push({ text: `"${title}${titlePunct}" ` });

  if (container) {
    segs.push({ text: container, italic: true });
  }

  const details: string[] = [];
  if (source.sourceType === 'journal') {
    if (volume) details.push(`vol. ${volume}`);
    if (issue) details.push(`no. ${issue}`);
    if (year) details.push(year);
    if (pages) details.push(`pp. ${pages}`);
  } else if (source.sourceType === 'conference') {
    if (publisher) details.push(publisher);
    if (year) details.push(year);
    if (pages) details.push(`pp. ${pages}`);
  } else if (source.sourceType === 'video') {
    if (publisher && publisher !== container) details.push(publisher);
    if (year) details.push(year);
  } else {
    if (publisher && publisher !== container) details.push(publisher);
    if (year) details.push(year);
  }

  if (link.url) {
    details.push(link.url);
  }

  if (details.length > 0) {
    segs.push({ text: `${container ? ', ' : ''}${details.join(', ')}.` });
  } else if (container) {
    segs.push({ text: '.' });
  }

  if ((source.sourceType === 'website' || source.sourceType === 'video') && accessDate) {
    segs.push({ text: ` Accessed ${accessDate}.` });
  }

  return mergeSegments(segs);
}

function formatHarvardBibliography(source: CitationSource, authors: CleanAuthor[]): CitationSegment[] {
  const segs: CitationSegment[] = [];
  const authorText = formatAuthorsListHarvard(authors);
  const year = source.year.trim() || 'n.d.';
  const title = source.title.trim() || 'Untitled source';
  const container = source.container.trim();
  const volume = source.volume.trim();
  const issue = source.issue.trim();
  const pages = source.pages.trim();
  const publisher = source.publisher.trim();
  const link = normalizeDoiOrUrl(source.doiOrUrl);
  const accessDate = formatAccessDate(source.accessDate, 'harvard');

  if (authorText) {
    segs.push({ text: `${authorText} (${year}) ` });
  }

  if (source.sourceType === 'book') {
    segs.push({ text: title, italic: true });
    if (!authorText) {
      segs.push({ text: ` (${year})` });
    }
    if (container) {
      segs.push({ text: `. ${container}` });
    }
    segs.push({ text: '.' });
    if (publisher) {
      segs.push({ text: ` ${ensurePeriodSuffix(publisher)}` });
    }
    if (link.url) {
      segs.push({
        text: link.isDoi ? ` doi:${link.doi}.` : ` Available at: ${link.url}.`,
      });
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'journal') {
    segs.push({ text: `'${title}'` });
    if (!authorText) {
      segs.push({ text: ` (${year})` });
    }
    if (container) {
      segs.push({ text: ', ' });
      segs.push({ text: container, italic: true });
    }
    if (volume) {
      segs.push({ text: `, ${volume}${issue ? `(${issue})` : ''}` });
    }
    if (pages) {
      segs.push({ text: `, pp. ${pages}` });
    }
    segs.push({ text: '.' });
    if (link.url) {
      segs.push({
        text: link.isDoi ? ` doi:${link.doi}.` : ` Available at: ${link.url}`,
      });
      if (!link.isDoi && accessDate) {
        segs.push({ text: ` (Accessed: ${accessDate}).` });
      } else if (!link.isDoi) {
        segs.push({ text: '.' });
      }
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'conference') {
    segs.push({ text: `'${title}'` });
    if (!authorText) {
      segs.push({ text: ` (${year})` });
    }
    if (container) {
      segs.push({ text: ', in ' });
      segs.push({ text: container, italic: true });
    }
    segs.push({ text: '.' });
    if (publisher) {
      segs.push({ text: ` ${publisher}${pages ? ',' : '.'}` });
    }
    if (pages) {
      segs.push({ text: ` pp. ${pages}.` });
    }
    if (link.url) {
      segs.push({
        text: link.isDoi ? ` doi:${link.doi}.` : ` Available at: ${link.url}.`,
      });
    }
    return mergeSegments(segs);
  }

  segs.push({ text: title, italic: true });
  if (!authorText) {
    segs.push({ text: ` (${year})` });
  }
  if (source.sourceType === 'video') {
    segs.push({ text: ' [Video]' });
  }
  segs.push({ text: '.' });
  if (container) {
    segs.push({ text: ` ${ensurePeriodSuffix(container)}` });
  }
  if (link.url) {
    segs.push({ text: ` Available at: ${link.url}` });
    if (accessDate) {
      segs.push({ text: ` (Accessed: ${accessDate}).` });
    } else {
      segs.push({ text: '.' });
    }
  } else if (accessDate) {
    segs.push({ text: ` (Accessed: ${accessDate}).` });
  }
  return mergeSegments(segs);
}

function formatChicagoBibliography(source: CitationSource, authors: CleanAuthor[]): CitationSegment[] {
  const segs: CitationSegment[] = [];
  const authorText = formatAuthorsListChicago(authors);
  const year = source.year.trim() || 'n.d.';
  const title = source.title.trim() || 'Untitled source';
  const container = source.container.trim();
  const volume = source.volume.trim();
  const issue = source.issue.trim();
  const pages = source.pages.trim();
  const publisher = source.publisher.trim();
  const link = normalizeDoiOrUrl(source.doiOrUrl);
  const accessDate = formatAccessDate(source.accessDate, 'chicago');

  if (authorText) {
    segs.push({ text: `${ensurePeriodSuffix(authorText)} ${year}. ` });
  }

  if (source.sourceType === 'book') {
    segs.push({ text: title, italic: true });
    segs.push({ text: endsWithSentencePunctuation(title) ? ' ' : '. ' });
    if (!authorText) {
      segs.push({ text: `${year}. ` });
    }
    if (container) {
      segs.push({ text: `${ensurePeriodSuffix(container)} ` });
    }
    if (publisher) {
      segs.push({ text: `${ensurePeriodSuffix(publisher)}` });
    }
    if (link.url) {
      segs.push({ text: `${publisher ? ' ' : ''}${ensurePeriodSuffix(link.url)}` });
    }
    return mergeSegments(segs);
  }

  const titlePunct = endsWithSentencePunctuation(title) ? '' : '.';
  segs.push({ text: `"${title}${titlePunct}" ` });
  if (!authorText) {
    segs.push({ text: `${year}. ` });
  }

  if (source.sourceType === 'journal') {
    if (container) {
      segs.push({ text: container, italic: true });
    }
    if (volume) {
      segs.push({ text: ` ${volume}` });
    }
    if (issue) {
      segs.push({ text: `, no. ${issue}` });
    }
    if (pages) {
      segs.push({ text: `: ${pages}` });
    }
    segs.push({ text: '.' });
    if (link.url) {
      segs.push({ text: ` ${ensurePeriodSuffix(link.url)}` });
    }
    return mergeSegments(segs);
  }

  if (source.sourceType === 'conference') {
    if (container) {
      segs.push({ text: 'Paper presented at ' });
      segs.push({ text: container, italic: true });
    }
    if (publisher) {
      segs.push({ text: `${container ? ', ' : ''}${publisher}` });
    }
    if (pages) {
      segs.push({ text: `, pp. ${pages}` });
    }
    segs.push({ text: '.' });
    if (link.url) {
      segs.push({ text: ` ${ensurePeriodSuffix(link.url)}` });
    }
    return mergeSegments(segs);
  }

  if (container) {
    segs.push({ text: container, italic: true });
    if (source.sourceType === 'video') {
      segs.push({ text: ', Video' });
    }
    segs.push({ text: '.' });
  } else if (source.sourceType === 'video') {
    segs.push({ text: 'Video.' });
  }

  if (accessDate) {
    segs.push({ text: ` Accessed ${accessDate}.` });
  }
  if (link.url) {
    segs.push({ text: ` ${ensurePeriodSuffix(link.url)}` });
  }

  return mergeSegments(segs);
}

export function formatCitation(
  source: CitationSource,
  style: CitationStyle
): FormattedCitation {
  const authors = getCleanAuthors(source.authors);
  let bibliography: CitationSegment[];

  if (style === 'apa') {
    bibliography = formatApaBibliography(source, authors);
  } else if (style === 'mla') {
    bibliography = formatMlaBibliography(source, authors);
  } else if (style === 'harvard') {
    bibliography = formatHarvardBibliography(source, authors);
  } else {
    bibliography = formatChicagoBibliography(source, authors);
  }

  const inText = formatInTextSegments(source, authors, style);
  const plainBibliography = segmentsToPlain(bibliography);
  const plainInText = segmentsToPlain(inText);

  const primarySortToken =
    authors[0]?.last || authors[0]?.first || source.title || source.container || 'zzz';
  const sortKey = `${primarySortToken.trim().toLowerCase()}::${source.year.trim()}::${source.title.trim().toLowerCase()}`;

  return {
    bibliography,
    inText,
    plainBibliography,
    plainInText,
    sortKey,
  };
}

export function sortSources(
  sources: CitationSource[],
  style: CitationStyle,
  sortOrder: SortOrder
): CitationSource[] {
  const copy = [...sources];
  if (sortOrder === 'recent') {
    return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  if (sortOrder === 'year-desc') {
    return copy.sort((a, b) => {
      const yearA = parseInt(a.year, 10) || 0;
      const yearB = parseInt(b.year, 10) || 0;
      if (yearB !== yearA) return yearB - yearA;
      return formatCitation(a, style).plainBibliography.localeCompare(
        formatCitation(b, style).plainBibliography
      );
    });
  }
  copy.sort((a, b) => {
    const formattedA = formatCitation(a, style);
    const formattedB = formatCitation(b, style);
    const cmp = formattedA.plainBibliography.localeCompare(
      formattedB.plainBibliography,
      undefined,
      { sensitivity: 'base' }
    );
    return sortOrder === 'za' ? -cmp : cmp;
  });
  return copy;
}

export function segmentsToHtml(segments: CitationSegment[]): string {
  const escapeHtml = (input: string) =>
    input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return segments
    .map((seg) => (seg.italic ? `<em>${escapeHtml(seg.text)}</em>` : escapeHtml(seg.text)))
    .join('');
}
