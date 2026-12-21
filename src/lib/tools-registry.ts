export type ToolCategory = 'documents' | 'work' | 'study' | 'dev' | 'daily';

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
  {
    id: 'daily',
    label: 'Daily',
    description: 'Budgets, converters, timers, QR tools, and everyday utilities.',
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
    name: 'Split Bills & Group Ledger',
    shortName: 'Split Bills',
    category: 'work',
    description:
      'Scan receipt photos locally via browser OCR, split itemized dishes, or manage multi-expense group ledgers with settle-up transfers.',
    href: '/tools/split-bills',
    keywords: ['split', 'bill', 'receipt', 'ocr', 'scan', 'ledger', 'group', 'trip', 'settle', 'owe'],
    acceptsMimeTypes: [],
    tags: ['Receipt OCR', 'Group Ledger', 'Settle-Up'],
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
  {
    slug: 'budget-tracker',
    name: 'Monthly Budget & Expense Tracker',
    shortName: 'Budget',
    category: 'daily',
    description:
      'Track income, category limits, rollover, recurring bills, and local CSV bank imports with zero server uploads.',
    href: '/tools/budget-tracker',
    keywords: ['budget', 'expense', 'tracker', 'monthly', 'money', 'csv', 'spending', 'savings', 'daily'],
    acceptsMimeTypes: [],
    tags: ['CSV Import', 'Rollover', 'Recurring'],
    shortcut: '9',
  },
  {
    slug: 'rent-splitter',
    name: 'Rent & Utilities Splitter',
    shortName: 'Rent Split',
    category: 'daily',
    description:
      'Split rent and household utilities equally, by room area, income, weights, or exact amounts with move-in/out proration.',
    href: '/tools/rent-splitter',
    keywords: ['rent', 'utilities', 'roommate', 'household', 'split', 'prorate', 'electricity', 'internet'],
    acceptsMimeTypes: [],
    tags: ['Proration', 'Area / Income', '.ics Due Date'],
  },
  {
    slug: 'loan-calculator',
    name: 'Loan, EMI & Installment Calculator',
    shortName: 'Loan Calc',
    category: 'daily',
    description:
      'Reducing-balance and flat-rate loan calculator with amortization schedule, extra payments, and 3-offer comparison.',
    href: '/tools/loan-calculator',
    keywords: ['loan', 'emi', 'mortgage', 'installment', 'bnpl', 'interest', 'amortization', 'compare'],
    acceptsMimeTypes: [],
    tags: ['Amortization', '3 Offers', 'CSV / .ics'],
    shortcut: '0',
  },
  {
    slug: 'qr-generator',
    name: 'QR Code Generator & Scanner',
    shortName: 'QR Tools',
    category: 'daily',
    description:
      'Generate PNG/SVG QR codes for URLs, Wi-Fi, text, email, SMS, or phone with contrast checks, plus browser-supported BarcodeDetector scanning.',
    href: '/tools/qr-generator',
    keywords: ['qr', 'wifi', 'url', 'barcode', 'scanner', 'svg', 'png', 'generator'],
    acceptsMimeTypes: [],
    tags: ['Wi-Fi / URL', 'PNG / SVG', 'Scanner'],
  },
  {
    slug: 'unit-converter',
    name: 'Unit Converter',
    shortName: 'Units',
    category: 'daily',
    description:
      'Convert length, mass, temperature, area, volume, cooking, data storage (SI vs binary), speed, time, pressure, energy, and angle.',
    href: '/tools/unit-converter',
    keywords: ['unit', 'converter', 'length', 'weight', 'temperature', 'cooking', 'bytes', 'speed', 'area'],
    acceptsMimeTypes: [],
    tags: ['13 Categories', 'SI / IEC', 'Multi-Unit'],
  },
  {
    slug: 'currency-converter',
    name: 'Offline Currency Converter',
    shortName: 'FX Manual',
    category: 'daily',
    description:
      'Manual-rate currency converter across 29 ISO currencies. Rates are entered and stored locally — zero live API calls.',
    href: '/tools/currency-converter',
    keywords: ['currency', 'fx', 'exchange', 'manual', 'offline', 'usd', 'eur', 'idr', 'jpy', 'chf'],
    acceptsMimeTypes: [],
    tags: ['29 Currencies', 'Manual Rates', 'Offline'],
  },
  {
    slug: 'percent-calculator',
    name: 'Percent, Discount, Tip & Markup',
    shortName: 'Percent',
    category: 'daily',
    description:
      'Calculate percentages, stacked and reverse discounts, tip splits, tax add/remove, and markup vs. margin formulas.',
    href: '/tools/percent-calculator',
    keywords: ['percent', 'discount', 'tip', 'markup', 'margin', 'tax', 'sale', 'calculator'],
    acceptsMimeTypes: [],
    tags: ['Reverse Discount', 'Markup/Margin', 'Tip Split'],
  },
  {
    slug: 'date-calculator',
    name: 'Date & Age Calculator',
    shortName: 'Date Calc',
    category: 'daily',
    description:
      'Exact age, date difference, business days with custom holidays, duration add/subtract, countdowns, and .ics reminders.',
    href: '/tools/date-calculator',
    keywords: ['date', 'age', 'days', 'business days', 'countdown', 'birthday', 'ics', 'holiday'],
    acceptsMimeTypes: [],
    tags: ['Business Days', 'Age / Diff', '.ics Export'],
  },
  {
    slug: 'text-toolbox',
    name: 'Text Toolbox & Diff Checker',
    shortName: 'Text Tools',
    category: 'daily',
    description:
      'Word counter, case converter, line sort/dedupe, LCS diff checker, and safe subset Markdown preview with zero raw HTML injection.',
    href: '/tools/text-toolbox',
    keywords: ['text', 'word count', 'case', 'diff', 'markdown', 'sort', 'dedupe', 'strings'],
    acceptsMimeTypes: [],
    tags: ['Diff LCS', 'Case / Sort', 'Safe Markdown'],
  },
  {
    slug: 'password-generator',
    name: 'Password Generator & Strength',
    shortName: 'Passwords',
    category: 'daily',
    description:
      'CSPRNG password generator using rejection sampling, entropy readout, and local heuristic strength estimator. Nothing stored or sent.',
    href: '/tools/password-generator',
    keywords: ['password', 'generator', 'security', 'entropy', 'random', 'crypto', 'strength'],
    acceptsMimeTypes: [],
    tags: ['CSPRNG', 'Zero Bias', 'Local Only'],
  },
  {
    slug: 'zip-tools',
    name: 'ZIP Creator & Extractor',
    shortName: 'ZIP Tools',
    category: 'daily',
    description:
      'Bundle files into ZIP archives or inspect and extract entries locally with path-traversal sanitization and zip-bomb guards.',
    href: '/tools/zip-tools',
    keywords: ['zip', 'archive', 'unzip', 'extract', 'compress', 'bundle', 'fflate'],
    acceptsMimeTypes: [],
    tags: ['Create / Unzip', 'Safe Extract', 'fflate'],
  },
  {
    slug: 'timetable-planner',
    name: 'Timetable & Shift Roster Planner',
    shortName: 'Timetable',
    category: 'daily',
    description:
      'Build weekly or A/B rotation class timetables and shift rosters with conflict checks, hour totals, print layout, and expanded .ics exports.',
    href: '/tools/timetable-planner',
    keywords: ['timetable', 'schedule', 'class', 'shift', 'roster', 'rotation', 'ics', 'planner'],
    acceptsMimeTypes: [],
    tags: ['A/B Rotation', 'Conflicts', '.ics Export'],
  },
  {
    slug: 'habit-tracker',
    name: 'Habit Tracker & Routine Board',
    shortName: 'Habits',
    category: 'daily',
    description:
      'Track daily, weekday, or X/week habits with streak freezes, month heatmaps, history editing, CSV export, and Pro PNG summary cards.',
    href: '/tools/habit-tracker',
    keywords: ['habit', 'routine', 'streak', 'tracker', 'heatmap', 'checklist', 'daily'],
    acceptsMimeTypes: [],
    tags: ['Streaks', 'Heatmap', 'CSV / .ics'],
  },
  {
    slug: 'pomodoro-timer',
    name: 'Standalone Focus Timer',
    shortName: 'Focus Timer',
    category: 'daily',
    description:
      'Drift-proof Pomodoro focus timer with target-timestamp timing, Web Audio chime, optional Wake Lock & notifications, and local session log.',
    href: '/tools/pomodoro-timer',
    keywords: ['pomodoro', 'focus', 'timer', 'study', 'break', 'productivity', 'chime'],
    acceptsMimeTypes: [],
    tags: ['No Drift', 'Web Audio', 'Session Log'],
  },
  {
    slug: 'countdown-reminders',
    name: 'Countdowns & Event Reminders',
    shortName: 'Countdowns',
    category: 'daily',
    description:
      'Pin upcoming exams, renewals, bills, or trips with live countdowns, yearly recurrence expansion, and RFC 5545 .ics alarm exports.',
    href: '/tools/countdown-reminders',
    keywords: ['countdown', 'reminder', 'event', 'exam', 'renewal', 'ics', 'alarm', 'days left'],
    acceptsMimeTypes: [],
    tags: ['Live Timer', 'Yearly .ics', 'Pinned'],
  },
  {
    slug: 'receipt-warranty-vault',
    name: 'Receipt & Warranty Vault',
    shortName: 'Receipts',
    category: 'daily',
    description:
      'Store compressed receipt photos locally with optional OCR auto-fill, warranty countdown badges, .ics expiry alerts, ZIP/CSV export, and Expense Pack handoff.',
    href: '/tools/receipt-warranty-vault',
    keywords: ['receipt', 'warranty', 'vault', 'ocr', 'expiry', 'guarantee', 'serial', 'backup'],
    acceptsMimeTypes: [],
    tags: ['OCR Fill', 'Warranty .ics', 'ZIP Export'],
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
