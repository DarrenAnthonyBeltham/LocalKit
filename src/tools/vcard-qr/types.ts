export interface VCardContact {
  fullName: string;
  jobTitle: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  socialUrl: string;
  address: string;
  bioNote: string;
}

export type QrErrorLevel = 'M' | 'Q' | 'H';

export interface QrStyleConfig {
  fgColor: string;
  bgColor: string;
  errorCorrection: QrErrorLevel;
  logoDataUrl: string | null;
  logoName: string;
  logoScale: number;
}

export type CardFinish = 'light' | 'dark';

export interface PdfSheetConfig {
  paperSize: 'a4' | 'letter';
  cardsPerSheet: 8 | 10;
  showCutMarks: boolean;
  cardFinish: CardFinish;
}

export function createEmptyContact(): VCardContact {
  return {
    fullName: '',
    jobTitle: '',
    company: '',
    phone: '',
    email: '',
    website: '',
    socialUrl: '',
    address: '',
    bioNote: '',
  };
}

export function createSampleContact(): VCardContact {
  return {
    fullName: 'Elena Vance',
    jobTitle: 'Principal Product Designer',
    company: 'Atelier Nord Systems',
    phone: '+41 44 580 24 90',
    email: 'elena@ateliernord.ch',
    website: 'https://ateliernord.ch',
    socialUrl: 'https://github.com/elenavance',
    address: 'Talstrasse 82, 8001 Zurich',
    bioNote: 'Design systems, tactile interfaces, and local-first software.',
  };
}

export function createDefaultQrStyle(): QrStyleConfig {
  return {
    fgColor: '#09090b',
    bgColor: '#ffffff',
    errorCorrection: 'M',
    logoDataUrl: null,
    logoName: '',
    logoScale: 0.22,
  };
}

export function createDefaultPdfSheetConfig(): PdfSheetConfig {
  return {
    paperSize: 'a4',
    cardsPerSheet: 10,
    showCutMarks: true,
    cardFinish: 'light',
  };
}

export function normalizeContact(raw: unknown): VCardContact {
  const base = createEmptyContact();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Record<string, unknown>;
  return {
    fullName: typeof obj.fullName === 'string' ? obj.fullName : base.fullName,
    jobTitle: typeof obj.jobTitle === 'string' ? obj.jobTitle : base.jobTitle,
    company: typeof obj.company === 'string' ? obj.company : base.company,
    phone: typeof obj.phone === 'string' ? obj.phone : base.phone,
    email: typeof obj.email === 'string' ? obj.email : base.email,
    website: typeof obj.website === 'string' ? obj.website : base.website,
    socialUrl: typeof obj.socialUrl === 'string' ? obj.socialUrl : base.socialUrl,
    address: typeof obj.address === 'string' ? obj.address : base.address,
    bioNote: typeof obj.bioNote === 'string' ? obj.bioNote : base.bioNote,
  };
}
