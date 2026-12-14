export type SourceKind = 'pdf' | 'image';

export interface SourcePdf {
  id: string;
  name: string;
  bytes: Uint8Array;
  kind: SourceKind;
}

export interface PageEntry {
  id: string;
  sourceId: string;
  sourceName: string;
  pageIndex: number;
  rotation: number;
  kind: SourceKind;
}

export type PageNumberFormat = 'none' | 'x-of-n' | 'page-x';

export type WatermarkMode = 'diagonal' | 'tiled';

export interface WatermarkSettings {
  text: string;
  mode: WatermarkMode;
  opacity: number;
  fontSize: number;
}

export interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
}

export interface PdfBuildOptions {
  watermark: WatermarkSettings;
  pageNumberFormat: PageNumberFormat;
  metadata: PdfMetadata;
  isPro: boolean;
}
