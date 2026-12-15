export type CompressionDensity = 'concise' | 'balanced' | 'detailed';

export type SentenceSignal =
  | 'heading'
  | 'definition'
  | 'numbered'
  | 'optimal-length'
  | 'key-term';

export interface ExtractedPageLine {
  text: string;
  fontSize: number;
  isParagraphBreak: boolean;
}

export interface RawExtractedPage {
  pageNumber: number;
  lines: ExtractedPageLine[];
  medianFontSize: number;
  rawText: string;
}

export interface ScoredSentence {
  id: string;
  pageNumber: number;
  indexInDoc: number;
  text: string;
  sectionHeading: string;
  score: number;
  tfIsfScore: number;
  signals: SentenceSignal[];
  isHeading: boolean;
  isDefinition: boolean;
  isNumberedItem: boolean;
  wordCount: number;
}

export interface CustomTakeaway {
  id: string;
  pageNumber: number | null;
  text: string;
  sectionHeading: string;
}

export interface OutlineBullet {
  id: string;
  kind: 'extracted' | 'custom';
  pageNumber: number | null;
  text: string;
  signals: SentenceSignal[];
  score: number;
}

export interface StudyOutlineSection {
  key: string;
  pageNumber: number;
  sectionTitle: string;
  bullets: OutlineBullet[];
}

export interface ExtractedStudyDocument {
  fileName: string;
  title: string;
  fileSizeBytes: number;
  pageCount: number;
  totalWords: number;
  pages: RawExtractedPage[];
  sentences: ScoredSentence[];
  topTerms: string[];
  isSample: boolean;
}

export const DENSITY_RATIOS: Record<CompressionDensity, number> = {
  concise: 0.15,
  balanced: 0.3,
  detailed: 0.5,
};

export const DENSITY_LABELS: Record<CompressionDensity, string> = {
  concise: 'Concise 15%',
  balanced: 'Balanced 30%',
  detailed: 'Detailed 50%',
};
