export type ToolCategory = 'documents' | 'work' | 'study' | 'dev';

export interface ToolCategoryMeta {
  id: ToolCategory;
  label: string;
  description: string;
}

export interface ToolDefinition {
  slug: string;
  name: string;
  shortName: string;
  category: ToolCategory;
  description: string;
  href: string;
  keywords: readonly string[];
  acceptsMimeTypes: readonly string[];
  tags: readonly string[];
  shortcut?: string;
}

export const TOOL_CATEGORIES: readonly ToolCategoryMeta[] = [
  {
    id: 'documents',
    label: 'Documents',
    description: 'Images, PDFs, compression, and file conversion.',
  },
  {
    id: 'work',
    label: 'Work',
    description: 'Invoices, resumes, and client-facing documents.',
  },
  {
    id: 'study',
    label: 'Study',
    description: 'Flashcards, citations, grades, and assignment planners.',
  },
  {
    id: 'dev',
    label: 'Dev',
    description: 'CSS keyframes, tokens, and front-end utilities.',
  },
];

export const TOOLS_REGISTRY: readonly ToolDefinition[] = [
  {
    slug: 'image-compressor',
    name: 'Image Compressor & Converter',
    shortName: 'Images',
    category: 'documents',
    description:
      'Web Worker JPG compression, UPNG palette quantization, WebP conversion, resizing, and bulk ZIP archives.',
    href: '/tools/image-compressor',
    keywords: ['image', 'compress', 'jpg', 'jpeg', 'png', 'webp', 'upng', 'resize', 'zip', 'converter'],
    acceptsMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/*'],
    tags: ['UPNG', 'WebP', 'Web Worker', '⌘V Paste'],
    shortcut: '1',
  },
  {
    slug: 'pdf-merger',
    name: 'PDF Merger, Splitter & Organizer',
    shortName: 'PDF',
    category: 'documents',
    description:
      'Reorder page thumbnails, rotate orientations, watermark, extract ranges, or split pages to ZIP.',
    href: '/tools/pdf-merger',
    keywords: ['pdf', 'merge', 'split', 'rotate', 'watermark', 'extract', 'pages', 'zip', 'organize'],
    acceptsMimeTypes: ['application/pdf'],
    tags: ['Merge', 'Reorder', 'Split ZIP', 'Watermark'],
    shortcut: '2',
  },
  {
    slug: 'pdf-form-filler',
    name: 'PDF Application Form Filler',
    shortName: 'Form Filler',
    category: 'documents',
    description:
      'Auto-detect AcroForm inputs and flat checkboxes in job or intake PDFs, type answers, toggle boxes, sign, and flatten.',
    href: '/tools/pdf-form-filler',
    keywords: ['pdf', 'form', 'fill', 'application', 'job', 'checkbox', 'acroform', 'sign', 'input'],
    acceptsMimeTypes: [],
    tags: ['AcroForm', 'Auto-Detect', 'Checkboxes', 'Flatten PDF'],
  },
  {
    slug: 'invoice-generator',
    name: 'Invoice Generator',
    shortName: 'Invoice',
    category: 'work',
    description:
      'Multi-currency invoices with 3 templates, IndexedDB client directory, signature pad, and vector PDF.',
    href: '/tools/invoice-generator',
    keywords: ['invoice', 'billing', 'receipt', 'client', 'pdf', 'tax', 'signature', 'currency'],
    acceptsMimeTypes: [],
    tags: ['Vector PDF', 'Clients DB', '3 Templates'],
    shortcut: '3',
  },
  {
    slug: 'ats-resume',
    name: 'ATS Resume Formatter',
    shortName: 'Resume',
    category: 'work',
    description:
      'Single-column semantic resumes with job description match scoring and PDF or DOCX export.',
    href: '/tools/ats-resume',
    keywords: ['resume', 'cv', 'ats', 'docx', 'job', 'keywords', 'match', 'career'],
    acceptsMimeTypes: [],
    tags: ['Single-Column', 'DOCX', 'Match Score'],
    shortcut: '4',
  },
  {
    slug: 'timesheet',
    name: 'Timesheet → Invoice',
    shortName: 'Timesheet',
    category: 'work',
    description:
      'Live clock-in/out stopwatch, manual time logs, weekly rollup chart, and 1-click invoice handoff.',
    href: '/tools/timesheet',
    keywords: ['timesheet', 'time', 'tracker', 'stopwatch', 'hours', 'billing', 'invoice'],
    acceptsMimeTypes: [],
    tags: ['Stopwatch', 'Weekly Rollup', 'Invoice Handoff'],
    shortcut: '6',
  },
  {
    slug: 'expense-pack',
    name: 'Expense Report Pack',
    shortName: 'Expenses',
    category: 'work',
    description:
      'Batch receipt organizer with category totals, combined cover-page Receipt PDF, and CSV export.',
    href: '/tools/expense-pack',
    keywords: ['expense', 'receipt', 'reimbursement', 'pdf', 'csv', 'bookkeeping', 'finance'],
    acceptsMimeTypes: [],
    tags: ['Receipt PDF', 'CSV Totals', 'IndexedDB'],
    shortcut: '7',
  },
  {
    slug: 'split-bills',
    name: 'Split Bills & Receipt Scanner',
    shortName: 'Split Bills',
    category: 'work',
    description:
      'Scan receipt photos locally via browser OCR, assign dishes per person, prorate tax & tip, and export PNG or chat summaries.',
    href: '/tools/split-bills',
    keywords: ['split', 'bill', 'receipt', 'ocr', 'scan', 'dinner', 'tax', 'tip', 'share', 'owe'],
    acceptsMimeTypes: [],
    tags: ['Receipt OCR', 'Itemized Split', 'PNG Card'],
  },
  {
    slug: 'cover-letter',
    name: 'Cover Letter Builder',
    shortName: 'Cover Letter',
    category: 'work',
    description:
      'Auto-import resume data, match job description keywords, edit 3-paragraph tones, and export PDF or DOCX.',
    href: '/tools/cover-letter',
    keywords: ['cover letter', 'resume', 'job', 'ats', 'docx', 'application', 'career'],
    acceptsMimeTypes: [],
    tags: ['Tone Switcher', 'JD Match', 'DOCX'],
    shortcut: '8',
  },
  {
    slug: 'job-tracker',
    name: 'Job Application Tracker',
    shortName: 'Job Tracker',
    category: 'work',
    description:
      'Track job applications in Table or Kanban pipeline views with follow-up badges, CSV, and .ics calendar export.',
    href: '/tools/job-tracker',
    keywords: ['job', 'tracker', 'application', 'kanban', 'pipeline', 'interview', 'ics', 'career'],
    acceptsMimeTypes: [],
    tags: ['Kanban', 'Follow-ups', '.ics Export'],
  },
  {
    slug: 'pay-calculator',
    name: 'Take-Home Pay Calculator',
    shortName: 'Pay Calc',
    category: 'work',
    description:
      'Gross-to-net salary calculator with overtime, deductions, rate conversions, and side-by-side offer comparison.',
    href: '/tools/pay-calculator',
    keywords: ['salary', 'pay', 'tax', 'net', 'gross', 'hourly', 'overtime', 'offer', 'calculator'],
    acceptsMimeTypes: [],
    tags: ['Gross-to-Net', 'Rate Table', 'Offer Compare'],
  },
  {
    slug: 'vcard-qr',
    name: 'vCard & QR Contact Card',
    shortName: 'vCard QR',
    category: 'work',
    description:
      'Generate offline vCard 3.0 digital business cards with live PNG/SVG QR codes, .vcf download, and print sheets.',
    href: '/tools/vcard-qr',
    keywords: ['vcard', 'qr', 'contact', 'vcf', 'business card', 'network', 'print'],
    acceptsMimeTypes: [],
    tags: ['vCard 3.0', 'PNG / SVG', 'Print Sheet'],
  },
  {
    slug: 'contract-checklist',
    name: 'Contract & NDA Checklist',
    shortName: 'Contracts',
    category: 'work',
    description:
      'Local keyword scanner flagging IP, non-compete, liability, auto-renewal, and payment risks in text or PDFs.',
    href: '/tools/contract-checklist',
    keywords: ['contract', 'nda', 'msa', 'redline', 'legal', 'checklist', 'pdf', 'clauses'],
    acceptsMimeTypes: [],
    tags: ['8 Risk Rules', 'PDF Text', 'Redline Notes'],
  },
  {
    slug: 'flashcards',
    name: 'Spaced Repetition Flashcards',
    shortName: 'Flashcards',
    category: 'study',
    description:
      'Offline SM-2 spaced repetition deck studio with keyboard study mode, bulk paste, and Anki TSV/CSV support.',
    href: '/tools/flashcards',
    keywords: ['flashcards', 'sm2', 'spaced repetition', 'anki', 'study', 'memory', 'tsv', 'csv'],
    acceptsMimeTypes: [],
    tags: ['SM-2', 'Anki TSV/CSV', 'Offline Decks'],
  },
  {
    slug: 'citations',
    name: 'Citation & Bibliography Formatter',
    shortName: 'Citations',
    category: 'study',
    description:
      'Format APA 7th, MLA 9th, Harvard, and Chicago citations with BibTeX and hanging-indent DOCX export.',
    href: '/tools/citations',
    keywords: ['citation', 'bibliography', 'apa', 'mla', 'harvard', 'chicago', 'bibtex', 'references'],
    acceptsMimeTypes: [],
    tags: ['APA / MLA', 'BibTeX', 'DOCX Export'],
  },
  {
    slug: 'gpa-calculator',
    name: 'Grade & GPA Solver',
    shortName: 'GPA Solver',
    category: 'study',
    description:
      'Weighted course grades, final exam score solver, and multi-scale cumulative GPA target planner.',
    href: '/tools/gpa-calculator',
    keywords: ['gpa', 'grade', 'final exam', 'weighted', 'calculator', 'semester', 'credits'],
    acceptsMimeTypes: [],
    tags: ['Weighted', 'Final Solver', 'Target GPA'],
  },
  {
    slug: 'deadlines',
    name: 'Assignment Deadline Board',
    shortName: 'Deadlines',
    category: 'study',
    description:
      'Course-tagged assignment countdown board with task-attached Pomodoro timer and .ics calendar export.',
    href: '/tools/deadlines',
    keywords: ['assignment', 'deadline', 'pomodoro', 'timer', 'ics', 'calendar', 'study', 'tasks'],
    acceptsMimeTypes: [],
    tags: ['Pomodoro', 'Countdowns', '.ics Export'],
  },
  {
    slug: 'pdf-notes',
    name: 'PDF → Study Notes Extractor',
    shortName: 'PDF Notes',
    category: 'study',
    description:
      'Extract ranked key sentences with page citations from lecture PDFs into Markdown, print, or DOCX outlines.',
    href: '/tools/pdf-notes',
    keywords: ['pdf', 'notes', 'summary', 'study', 'lecture', 'extract', 'markdown', 'docx'],
    acceptsMimeTypes: [],
    tags: ['TF-ISF', '[p. X] Citations', '1-Page Print'],
  },
  {
    slug: 'css-animator',
    name: 'CSS & Tailwind Animation Studio',
    shortName: 'Animator',
    category: 'dev',
    description:
      'Sculpt cubic-bezier curves and multi-stop keyframes for Raw CSS or Tailwind v4 @theme.',
    href: '/tools/css-animator',
    keywords: ['css', 'tailwind', 'animation', 'keyframes', 'cubic-bezier', 'easing', 'motion', 'theme'],
    acceptsMimeTypes: [],
    tags: ['Keyframes', 'Cubic-Bezier', 'Tailwind v4'],
    shortcut: '5',
  },
];

export function getToolsByCategory(category: ToolCategory): ToolDefinition[] {
  return TOOLS_REGISTRY.filter((tool) => tool.category === category);
}

export function getToolByPath(pathname: string): ToolDefinition | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return TOOLS_REGISTRY.find((tool) => tool.href === normalized);
}

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return TOOLS_REGISTRY.find((tool) => tool.slug === slug);
}

export function matchToolForFile(file: Pick<File, 'type' | 'name'>): ToolDefinition | undefined {
  const mime = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();

  if (mime.startsWith('image/')) {
    return TOOLS_REGISTRY.find((tool) => tool.acceptsMimeTypes.includes('image/*'));
  }

  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    return TOOLS_REGISTRY.find((tool) => tool.acceptsMimeTypes.includes('application/pdf'));
  }

  if (!mime) return undefined;

  return TOOLS_REGISTRY.find((tool) => tool.acceptsMimeTypes.includes(mime));
}
