export interface ComparePageMeta {
  slug: string;
  href: string;
  title: string;
  subtitle: string;
  tool: string;
}

export const COMPARE_PAGES: readonly ComparePageMeta[] = [
  {
    slug: 'ilovepdf-alternative',
    href: '/compare/ilovepdf-alternative',
    title: 'Privacy-Safe iLovePDF Alternative',
    subtitle: 'Merge, compress, sign & clean scanned PDFs with zero server uploads',
    tool: 'PDF Studio',
  },
  {
    slug: 'tinypng-alternative',
    href: '/compare/tinypng-alternative',
    title: 'Private TinyPNG Alternative',
    subtitle: 'Batch compress JPG/PNG/WebP and hit exact KB targets offline in Web Workers',
    tool: 'Photo & ID Studio',
  },
  {
    slug: 'free-invoice-generator-no-upload',
    href: '/compare/free-invoice-generator-no-upload',
    title: 'Free Invoice Generator Without Uploading Data',
    subtitle: 'Swiss-grid vector PDFs, client directory & payment QR stored locally in IndexedDB',
    tool: 'Invoice Generator',
  },
  {
    slug: 'ats-resume-builder-no-signup',
    href: '/compare/ats-resume-builder-no-signup',
    title: 'Free ATS Resume Builder Without Sign-Up',
    subtitle: 'Single-column ATS X-Ray parser, bullet linter, JD match & DOCX export locally',
    tool: 'ATS Resume Workbench',
  },
  {
    slug: 'splitwise-alternative',
    href: '/compare/splitwise-alternative',
    title: 'Private Splitwise Alternative',
    subtitle: 'No account required — scan receipts via local OCR and settle bills cleanly',
    tool: 'Split Bills & Receipt Scanner',
  },
];
