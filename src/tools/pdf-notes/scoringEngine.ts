import {
  DENSITY_RATIOS,
  type CompressionDensity,
  type CustomTakeaway,
  type ExtractedStudyDocument,
  type RawExtractedPage,
  type ScoredSentence,
  type SentenceSignal,
  type StudyOutlineSection,
} from './types';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'between', 'both',
  'but', 'by', 'can', 'could', 'did', 'do', 'does', 'during', 'each', 'either',
  'for', 'from', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers',
  'him', 'his', 'how', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just',
  'may', 'might', 'more', 'most', 'must', 'no', 'nor', 'not', 'now', 'of', 'on',
  'once', 'only', 'or', 'other', 'our', 'out', 'over', 'own', 'same', 'she',
  'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under',
  'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which',
  'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your',
]);

const DEFINITION_CUE_PATTERNS: readonly RegExp[] = [
  /\bis defined as\b/i,
  /\brefers to\b/i,
  /\bis known as\b/i,
  /\bcan be described as\b/i,
  /\bmeans that\b/i,
  /\bdenotes\b/i,
  /\bconsists of\b/i,
  /\bis the process of\b/i,
  /\bis a type of\b/i,
  /\bis called\b/i,
  /\bdefined by\b/i,
  /\bin contrast to\b/i,
  /\bproves that\b/i,
  /\bguarantees?\b/i,
  /\bkey takeaway\b/i,
  /\btheorem\s*:/i,
  /\bformula\s*:/i,
];

const NUMBERED_LIST_PATTERN = /^(?:\d{1,2}[.)]\s+|[a-zA-Z][.)]\s+|[•●▪◦-]\s+|(?:First|Second|Third|Fourth|Finally|Note|Summary)\s*[,:]\s+)/;

const NUMBERED_HEADING_PATTERN = /^(?:(?:\d+(?:\.\d+)*\.?|[IVXLC]+\.)\s+[A-Z]|(?:Chapter|Section|Part|Unit|Module|Lecture|Topic|Appendix)\s+[\dIVXA-Z]+)/i;

const PAGE_FOOTER_PATTERN = /^(?:page\s+\d+(?:\s+of\s+\d+)?|\d+\s*\/\s*\d+|\d+)$/i;

function isLikelyHeadingLine(text: string, fontSize: number, medianFontSize: number): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 3 || trimmed.length > 96) return false;
  if (PAGE_FOOTER_PATTERN.test(trimmed)) return false;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length > 13) return false;

  const hasLargerFont = fontSize >= medianFontSize * 1.15;
  const endsWithSentencePunctuation = /[.!?]$/.test(trimmed);
  const matchesHeadingPattern = NUMBERED_HEADING_PATTERN.test(trimmed);
  const lettersOnly = trimmed.replace(/[^a-zA-Z]/g, '');
  const isAllCaps =
    lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase();

  if (hasLargerFont && !endsWithSentencePunctuation) return true;
  if (matchesHeadingPattern && !endsWithSentencePunctuation) return true;
  if (isAllCaps && words.length <= 9) return true;

  if (!endsWithSentencePunctuation && words.length >= 2 && words.length <= 8) {
    const capitalizedWords = words.filter((w) => /^[A-Z0-9]/.test(w)).length;
    if (capitalizedWords / words.length >= 0.75 && !/,/.test(trimmed)) {
      return true;
    }
  }

  return false;
}

function splitParagraphIntoSentences(paragraph: string): string[] {
  const cleaned = paragraph.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  if (NUMBERED_LIST_PATTERN.test(cleaned) && cleaned.length <= 320) {
    return [cleaned];
  }

  const protectedText = cleaned
    .replace(/\b(e\.g|i\.e|et al|Fig|Dr|Prof|Mr|Ms|Mrs|vs|etc|No|Vol|Ch|Sec|p|pp)\./gi, '$1__DOT__')
    .replace(/(\d)\.(\d)/g, '$1__DOT__$2');

  const rawChunks = protectedText.split(/(?<=[.!?])\s+(?=[A-Z0-9(“"'])/);
  return rawChunks
    .map((chunk) => chunk.replace(/__DOT__/g, '.').trim())
    .filter((chunk) => chunk.length >= 12);
}

function tokenizeContentWords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
  return tokens;
}

function computeOptimalLengthScore(wordCount: number): {
  bonus: number;
  isOptimal: boolean;
} {
  if (wordCount >= 10 && wordCount <= 30) {
    return { bonus: 0.18, isOptimal: true };
  }
  if (wordCount >= 7 && wordCount <= 38) {
    return { bonus: 0.11, isOptimal: true };
  }
  if (wordCount >= 5 && wordCount <= 48) {
    return { bonus: 0.04, isOptimal: false };
  }
  return { bonus: 0, isOptimal: false };
}

function hasDefinitionCue(text: string): boolean {
  return DEFINITION_CUE_PATTERNS.some((pattern) => pattern.test(text));
}

function cleanDocumentTitle(fileName: string, firstHeading: string | undefined): string {
  if (firstHeading && firstHeading.length >= 4 && firstHeading.length <= 80) {
    return firstHeading;
  }
  return fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Study Notes';
}

interface CandidateSentence {
  pageNumber: number;
  text: string;
  sectionHeading: string;
  isHeading: boolean;
  isAfterHeading: boolean;
  isNumberedItem: boolean;
}

export function buildStudyDocument(
  fileName: string,
  fileSizeBytes: number,
  pages: RawExtractedPage[],
  isSample: boolean
): ExtractedStudyDocument {
  const candidates: CandidateSentence[] = [];
  let currentHeading = 'Page 1 Overview';
  let firstDetectedHeading: string | undefined;

  for (const page of pages) {
    let paragraphBuffer = '';
    let expectLeadSentence = false;

    const flushParagraph = () => {
      const normalized = paragraphBuffer.trim();
      paragraphBuffer = '';
      if (!normalized) return;

      const sentences = splitParagraphIntoSentences(normalized);
      sentences.forEach((sentenceText, idx) => {
        if (PAGE_FOOTER_PATTERN.test(sentenceText)) return;
        const isNumberedItem = NUMBERED_LIST_PATTERN.test(sentenceText);
        candidates.push({
          pageNumber: page.pageNumber,
          text: sentenceText,
          sectionHeading: currentHeading,
          isHeading: false,
          isAfterHeading: expectLeadSentence && idx === 0,
          isNumberedItem,
        });
      });
      if (sentences.length > 0) {
        expectLeadSentence = false;
      }
    };

    for (const line of page.lines) {
      if (PAGE_FOOTER_PATTERN.test(line.text)) continue;

      const isHeading = isLikelyHeadingLine(
        line.text,
        line.fontSize,
        page.medianFontSize
      );

      if (isHeading) {
        flushParagraph();
        currentHeading = line.text;
        if (!firstDetectedHeading) {
          firstDetectedHeading = line.text;
        }
        candidates.push({
          pageNumber: page.pageNumber,
          text: line.text,
          sectionHeading: currentHeading,
          isHeading: true,
          isAfterHeading: false,
          isNumberedItem: false,
        });
        expectLeadSentence = true;
        continue;
      }

      const startsList = NUMBERED_LIST_PATTERN.test(line.text);
      if (line.isParagraphBreak || startsList) {
        flushParagraph();
      }

      if (paragraphBuffer.endsWith('-')) {
        paragraphBuffer = `${paragraphBuffer.slice(0, -1)}${line.text}`;
      } else {
        paragraphBuffer = paragraphBuffer
          ? `${paragraphBuffer} ${line.text}`
          : line.text;
      }
    }

    flushParagraph();
  }

  const tokenLists = candidates.map((c) => tokenizeContentWords(c.text));
  const sentenceCount = Math.max(1, candidates.length);

  const sentenceFreq = new Map<string, number>();
  const globalTermFreq = new Map<string, number>();

  for (const tokens of tokenLists) {
    const uniqueInSentence = new Set(tokens);
    for (const term of uniqueInSentence) {
      sentenceFreq.set(term, (sentenceFreq.get(term) ?? 0) + 1);
    }
    for (const term of tokens) {
      globalTermFreq.set(term, (globalTermFreq.get(term) ?? 0) + 1);
    }
  }

  const rawTfIsfValues = tokenLists.map((tokens) => {
    if (tokens.length === 0) return 0;
    const localTf = new Map<string, number>();
    for (const token of tokens) {
      localTf.set(token, (localTf.get(token) ?? 0) + 1);
    }
    let totalWeight = 0;
    for (const [term, tf] of localTf.entries()) {
      const df = sentenceFreq.get(term) ?? 1;
      const isf = Math.log((sentenceCount + 1) / (df + 1)) + 1;
      totalWeight += (1 + Math.log(tf)) * isf;
    }
    return totalWeight / Math.sqrt(Math.max(4, tokens.length));
  });

  const maxTfIsf = Math.max(0.0001, ...rawTfIsfValues);

  const topTerms = Array.from(globalTermFreq.entries())
    .map(([term, count]) => {
      const df = sentenceFreq.get(term) ?? 1;
      const isf = Math.log((sentenceCount + 1) / (df + 1)) + 1;
      return { term, weight: count * isf };
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 8)
    .map((entry) => entry.term);

  const topTermSet = new Set(topTerms);

  let totalWords = 0;
  const scoredSentences: ScoredSentence[] = candidates.map((candidate, idx) => {
    const words = candidate.text.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    totalWords += wordCount;

    const normalizedTfIsf = rawTfIsfValues[idx] / maxTfIsf;
    const isDefinition = !candidate.isHeading && hasDefinitionCue(candidate.text);
    const lengthScore = candidate.isHeading
      ? { bonus: 0.08, isOptimal: false }
      : computeOptimalLengthScore(wordCount);

    const tokens = tokenLists[idx];
    const hasTopTerms = tokens.some((t) => topTermSet.has(t));

    let rawScore = normalizedTfIsf * 0.42;
    const signals: SentenceSignal[] = [];

    if (candidate.isHeading) {
      rawScore += 0.24;
      signals.push('heading');
    } else if (candidate.isAfterHeading) {
      rawScore += 0.14;
    }

    if (isDefinition) {
      rawScore += 0.30;
      signals.push('definition');
    }

    if (candidate.isNumberedItem) {
      rawScore += 0.20;
      signals.push('numbered');
    }

    if (lengthScore.isOptimal) {
      signals.push('optimal-length');
    }
    rawScore += lengthScore.bonus;

    if (hasTopTerms) {
      rawScore += 0.08;
      signals.push('key-term');
    }

    const boundedScore = Math.min(99, Math.max(12, Math.round(rawScore * 100)));

    return {
      id: `s-${candidate.pageNumber}-${idx}`,
      pageNumber: candidate.pageNumber,
      indexInDoc: idx,
      text: candidate.text,
      sectionHeading: candidate.sectionHeading,
      score: boundedScore,
      tfIsfScore: Number(normalizedTfIsf.toFixed(3)),
      signals,
      isHeading: candidate.isHeading,
      isDefinition,
      isNumberedItem: candidate.isNumberedItem,
      wordCount,
    };
  });

  return {
    fileName,
    title: cleanDocumentTitle(fileName, firstDetectedHeading),
    fileSizeBytes,
    pageCount: pages.length,
    totalWords,
    pages,
    sentences: scoredSentences,
    topTerms,
    isSample,
  };
}

export function selectSentenceIdsForDensity(
  sentences: readonly ScoredSentence[],
  density: CompressionDensity
): Set<string> {
  const nonHeadingSentences = sentences.filter((s) => !s.isHeading);
  if (nonHeadingSentences.length === 0) {
    return new Set(sentences.map((s) => s.id));
  }

  const ratio = DENSITY_RATIOS[density];
  const targetCount = Math.max(
    1,
    Math.min(nonHeadingSentences.length, Math.round(nonHeadingSentences.length * ratio))
  );

  const ranked = [...nonHeadingSentences].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.indexInDoc - b.indexInDoc;
  });

  const selected = new Set<string>();

  const pageNumbers = Array.from(new Set(nonHeadingSentences.map((s) => s.pageNumber)));
  if (targetCount >= pageNumbers.length) {
    for (const pageNum of pageNumbers) {
      const topOnPage = ranked.find((s) => s.pageNumber === pageNum);
      if (topOnPage) {
        selected.add(topOnPage.id);
      }
    }
  }

  for (const candidate of ranked) {
    if (selected.size >= targetCount) break;
    selected.add(candidate.id);
  }

  return selected;
}

export function buildStudyOutlineSections(
  sentences: readonly ScoredSentence[],
  includedIds: ReadonlySet<string>,
  customTakeaways: readonly CustomTakeaway[]
): StudyOutlineSection[] {
  const sectionMap = new Map<string, StudyOutlineSection>();

  const ensureSection = (pageNumber: number, sectionTitle: string): StudyOutlineSection => {
    const cleanTitle = sectionTitle.trim() || `Page ${pageNumber} Notes`;
    const key = `${pageNumber}::${cleanTitle}`;
    let existing = sectionMap.get(key);
    if (!existing) {
      existing = {
        key,
        pageNumber,
        sectionTitle: cleanTitle,
        bullets: [],
      };
      sectionMap.set(key, existing);
    }
    return existing;
  };

  for (const sentence of sentences) {
    if (!includedIds.has(sentence.id)) continue;
    if (sentence.isHeading) {
      ensureSection(sentence.pageNumber, sentence.text);
      continue;
    }
    const section = ensureSection(sentence.pageNumber, sentence.sectionHeading);
    section.bullets.push({
      id: sentence.id,
      kind: 'extracted',
      pageNumber: sentence.pageNumber,
      text: sentence.text,
      signals: sentence.signals,
      score: sentence.score,
    });
  }

  for (const takeaway of customTakeaways) {
    const pageNum = takeaway.pageNumber ?? 1;
    const title = takeaway.sectionHeading.trim() || 'Custom Takeaways';
    const section = ensureSection(pageNum, title);
    section.bullets.push({
      id: takeaway.id,
      kind: 'custom',
      pageNumber: takeaway.pageNumber,
      text: takeaway.text,
      signals: [],
      score: 100,
    });
  }

  return Array.from(sectionMap.values())
    .filter((section) => section.bullets.length > 0)
    .sort((a, b) => a.pageNumber - b.pageNumber);
}
