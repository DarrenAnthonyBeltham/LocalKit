export type SourceType = 'journal' | 'book' | 'website' | 'conference' | 'video';

export type CitationStyle = 'apa' | 'mla' | 'harvard' | 'chicago';

export type SortOrder = 'az' | 'za' | 'year-desc' | 'recent';

export interface AuthorName {
  id: string;
  firstName: string;
  lastName: string;
}

export interface CitationSource {
  id: string;
  sourceType: SourceType;
  authors: AuthorName[];
  year: string;
  title: string;
  container: string;
  volume: string;
  issue: string;
  pages: string;
  publisher: string;
  doiOrUrl: string;
  accessDate: string;
  updatedAt: string;
}

export interface CitationSegment {
  text: string;
  italic?: boolean;
}

export interface FormattedCitation {
  bibliography: CitationSegment[];
  inText: CitationSegment[];
  plainBibliography: string;
  plainInText: string;
  sortKey: string;
}

export const SOURCE_TYPE_OPTIONS: readonly {
  value: SourceType;
  label: string;
  shortLabel: string;
  containerLabel: string;
  containerPlaceholder: string;
  publisherLabel: string;
  publisherPlaceholder: string;
}[] = [
  {
    value: 'journal',
    label: 'Journal Article',
    shortLabel: 'Journal',
    containerLabel: 'Journal Name',
    containerPlaceholder: 'e.g. Nature Machine Intelligence',
    publisherLabel: 'Publisher (Optional)',
    publisherPlaceholder: 'e.g. Springer Nature',
  },
  {
    value: 'book',
    label: 'Book',
    shortLabel: 'Book',
    containerLabel: 'Edition / Series (Optional)',
    containerPlaceholder: 'e.g. 2nd ed. or MIT Press Series',
    publisherLabel: 'Publisher',
    publisherPlaceholder: 'e.g. The MIT Press',
  },
  {
    value: 'website',
    label: 'Website',
    shortLabel: 'Website',
    containerLabel: 'Website / Site Name',
    containerPlaceholder: 'e.g. MDN Web Docs',
    publisherLabel: 'Organization / Sponsor (Optional)',
    publisherPlaceholder: 'e.g. Mozilla Foundation',
  },
  {
    value: 'conference',
    label: 'Conference Paper',
    shortLabel: 'Conference',
    containerLabel: 'Proceedings / Conference Name',
    containerPlaceholder: 'e.g. Proceedings of CHI 2024',
    publisherLabel: 'Publisher / Organizer',
    publisherPlaceholder: 'e.g. ACM',
  },
  {
    value: 'video',
    label: 'Video / Lecture',
    shortLabel: 'Video',
    containerLabel: 'Platform / Channel',
    containerPlaceholder: 'e.g. YouTube — MIT OpenCourseWare',
    publisherLabel: 'Institution / Creator (Optional)',
    publisherPlaceholder: 'e.g. Massachusetts Institute of Technology',
  },
];

export const CITATION_STYLE_OPTIONS: readonly {
  value: CitationStyle;
  label: string;
  heading: string;
}[] = [
  { value: 'apa', label: 'APA 7th', heading: 'References' },
  { value: 'mla', label: 'MLA 9th', heading: 'Works Cited' },
  { value: 'harvard', label: 'Harvard', heading: 'References' },
  { value: 'chicago', label: 'Chicago', heading: 'Bibliography' },
];

export const SORT_ORDER_OPTIONS: readonly { value: SortOrder; label: string }[] = [
  { value: 'az', label: 'A → Z' },
  { value: 'za', label: 'Z → A' },
  { value: 'year-desc', label: 'Newest Year' },
  { value: 'recent', label: 'Recently Saved' },
];

export function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyAuthor(): AuthorName {
  return {
    id: generateClientId('auth'),
    firstName: '',
    lastName: '',
  };
}

export function createEmptyCitation(sourceType: SourceType = 'journal'): CitationSource {
  return {
    id: generateClientId('cit'),
    sourceType,
    authors: [createEmptyAuthor()],
    year: '',
    title: '',
    container: '',
    volume: '',
    issue: '',
    pages: '',
    publisher: '',
    doiOrUrl: '',
    accessDate: '',
    updatedAt: new Date().toISOString(),
  };
}

function isSourceType(value: unknown): value is SourceType {
  return (
    value === 'journal' ||
    value === 'book' ||
    value === 'website' ||
    value === 'conference' ||
    value === 'video'
  );
}

export function normalizeCitationSource(payload: unknown, fallbackId?: string): CitationSource {
  const raw = (typeof payload === 'object' && payload !== null ? payload : {}) as Record<
    string,
    unknown
  >;

  const rawAuthors = Array.isArray(raw.authors) ? raw.authors : [];
  const authors: AuthorName[] = rawAuthors
    .map((item) => {
      const a = (typeof item === 'object' && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        id: typeof a.id === 'string' && a.id ? a.id : generateClientId('auth'),
        firstName: typeof a.firstName === 'string' ? a.firstName : '',
        lastName: typeof a.lastName === 'string' ? a.lastName : '',
      };
    })
    .filter((a, idx, arr) => a.firstName.trim() || a.lastName.trim() || (idx === 0 && arr.length === 1));

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : fallbackId || generateClientId('cit'),
    sourceType: isSourceType(raw.sourceType) ? raw.sourceType : 'journal',
    authors: authors.length > 0 ? authors : [createEmptyAuthor()],
    year: typeof raw.year === 'string' ? raw.year : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    container: typeof raw.container === 'string' ? raw.container : '',
    volume: typeof raw.volume === 'string' ? raw.volume : '',
    issue: typeof raw.issue === 'string' ? raw.issue : '',
    pages: typeof raw.pages === 'string' ? raw.pages : '',
    publisher: typeof raw.publisher === 'string' ? raw.publisher : '',
    doiOrUrl: typeof raw.doiOrUrl === 'string' ? raw.doiOrUrl : '',
    accessDate: typeof raw.accessDate === 'string' ? raw.accessDate : '',
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function createSampleBibliography(): CitationSource[] {
  const now = Date.now();
  return [
    {
      id: 'sample-cit-journal',
      sourceType: 'journal',
      authors: [
        { id: 'sample-auth-1', firstName: 'Ashish', lastName: 'Vaswani' },
        { id: 'sample-auth-2', firstName: 'Noam', lastName: 'Shazeer' },
        { id: 'sample-auth-3', firstName: 'Niki', lastName: 'Parmar' },
      ],
      year: '2017',
      title: 'Attention is all you need',
      container: 'Advances in Neural Information Processing Systems',
      volume: '30',
      issue: '1',
      pages: '5998-6008',
      publisher: 'Curran Associates',
      doiOrUrl: '10.5555/3295222.3295349',
      accessDate: '',
      updatedAt: new Date(now - 4000).toISOString(),
    },
    {
      id: 'sample-cit-book',
      sourceType: 'book',
      authors: [{ id: 'sample-auth-4', firstName: 'Donald A.', lastName: 'Norman' }],
      year: '2013',
      title: 'The design of everyday things',
      container: 'Revised and expanded ed.',
      volume: '',
      issue: '',
      pages: '',
      publisher: 'Basic Books',
      doiOrUrl: '',
      accessDate: '',
      updatedAt: new Date(now - 3000).toISOString(),
    },
    {
      id: 'sample-cit-conference',
      sourceType: 'conference',
      authors: [
        { id: 'sample-auth-5', firstName: 'Martin', lastName: 'Kleppmann' },
        { id: 'sample-auth-6', firstName: 'Alastair R.', lastName: 'Beresford' },
      ],
      year: '2017',
      title: 'A conflict-free replicated JSON datatype',
      container: 'IEEE Transactions on Parallel and Distributed Systems Symposium',
      volume: '28',
      issue: '10',
      pages: '2733-2746',
      publisher: 'IEEE',
      doiOrUrl: '10.1109/TPDS.2017.2697382',
      accessDate: '',
      updatedAt: new Date(now - 2000).toISOString(),
    },
    {
      id: 'sample-cit-website',
      sourceType: 'website',
      authors: [{ id: 'sample-auth-7', firstName: 'Rachel', lastName: 'Andrew' }],
      year: '2025',
      title: 'Using IndexedDB for resilient offline web applications',
      container: 'MDN Web Docs',
      volume: '',
      issue: '',
      pages: '',
      publisher: 'Mozilla Foundation',
      doiOrUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
      accessDate: '2026-03-14',
      updatedAt: new Date(now - 1000).toISOString(),
    },
    {
      id: 'sample-cit-video',
      sourceType: 'video',
      authors: [{ id: 'sample-auth-8', firstName: 'Gilbert', lastName: 'Strang' }],
      year: '2020',
      title: 'Matrix methods in data analysis, signal processing, and machine learning',
      container: 'YouTube — MIT OpenCourseWare',
      volume: '',
      issue: '',
      pages: '',
      publisher: 'Massachusetts Institute of Technology',
      doiOrUrl: 'https://www.youtube.com/watch?v=Cx5Z-OslNWE',
      accessDate: '2026-02-18',
      updatedAt: new Date(now).toISOString(),
    },
  ];
}
