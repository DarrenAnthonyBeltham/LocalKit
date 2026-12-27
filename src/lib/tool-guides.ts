export interface ToolEditorialContent {
  heading: string;
  overview: readonly string[];
  steps: readonly string[];
  exampleTitle: string;
  exampleBody: string;
  tips: readonly string[];
  relatedToolSlugs: readonly string[];
  relatedGuideSlug?: string;
}

export const TOOL_EDITORIAL_GUIDES: Record<string, ToolEditorialContent> = {
  'image-compressor': {
    heading: 'How to Compress, Convert, and Crop Images Locally',
    overview: [
      'Large camera photos and screenshots routinely stall email attachments, slow down websites, and fail strict portal upload limits. LocalKit Image Compressor runs JPEG encoding, UPNG palette quantization, WebP conversion, resizing, and target-size binary search inside a dedicated browser Web Worker so your photos never leave your device.',
      'The workspace also includes an integrated ID / Passport & Social Photo Studio with official 300 DPI crops (2×2 in US, 35×45 mm EU/Passport, 3×4 cm, 4×6 cm, LinkedIn Square) plus social banner presets (LinkedIn Banner, YouTube Thumbnail, vertical Story, and X Header) and a 4×6 tiled print sheet generator.',
    ],
    steps: [
      'Drop one or more JPG, PNG, WebP, GIF, or AVIF images into the stage, paste directly from your clipboard (Ctrl+V / ⌘V), or switch to ID / Passport Photo mode.',
      'Choose your output format (Original, JPEG, PNG with UPNG quantization, or WebP), adjust the quality slider or enable Target KB/MB compression, and optionally cap maximum dimensions.',
      'Inspect the live before/after byte savings readout and preview rendered output directly in the queue.',
      'Download individual compressed files, package the full batch into a local ZIP archive, or hand an image straight into Invoice Generator as a logo.',
    ],
    exampleTitle: 'Example: Shrinking a 5.4 MB Phone Photo Under a 500 KB Portal Cap',
    exampleBody:
      'Drop a 4032×3024 JPEG captured on a smartphone, enable Target Size at 480 KB, and cap the longest edge to 1600 px. The binary-search encoder converges locally in up to seven passes—producing a sharp ~460 KB image ready for upload with zero manual guesswork.',
    tips: [
      'Use JPEG or WebP for photographs and scanned paper; keep PNG (UPNG quantized) for crisp UI screenshots, diagrams, and transparent logos.',
      'If a portal rejects HEIC files from an iPhone, note that browsers without native OS HEIC decoding cannot decode HEIC locally—convert to JPG/PNG on your device first.',
      'In ID Photo mode, toggle the eye-line alignment oval and use the 4×6 Print Sheet export to tile multiple passport copies with thin monochrome cut lines.',
    ],
    relatedToolSlugs: ['pdf-merger', 'zip-tools', 'invoice-generator'],
    relatedGuideSlug: 'compress-images-and-pdfs-under-upload-limits',
  },
  'pdf-merger': {
    heading: 'Organizing, Compressing, Signing, and Cleaning PDFs in Your Browser',
    overview: [
      'Preparing a clean PDF packet—combining a resume, certificates, signed forms, and phone scans into one file under an upload size limit—normally requires desktop software or risky cloud converters. LocalKit PDF Studio executes every operation inside browser memory using pdf-lib and pdfjs-dist.',
      'Switch cleanly between four modes in one workbench: Organize & Merge (reorder thumbnails, rotate pages, watermark, import JPG/PNG/WebP/AVIF images as A4 pages, or export pages as 2× PNG ZIP), Compress to Size (target MB/KB presets), Sign & Fill (canvas signature pad and text stamps), and Scan Cleanup (deskew, contrast, grayscale/binarize).',
    ],
    steps: [
      'Drop one or more PDF files or images onto the workspace to render crisp page thumbnails locally.',
      'Drag pages into your preferred order, rotate sideways scans, delete blank sheets, or select a specific page range to extract.',
      'Switch to Compress to Size for strict upload caps (< 1 MB, < 2 MB, < 5 MB, or custom KB), Sign & Fill to place signatures/dates, or Scan Cleanup to brighten camera scans.',
      'Export your final merged PDF or 2× DPI PNG ZIP archive directly to disk with zero server uploads.',
    ],
    exampleTitle: 'Example: Combining 3 Phone Scans and a Contract Under 2 MB',
    exampleBody:
      'Load your signed contract PDF alongside three phone photos of supporting ID documents in Scan Cleanup, apply contrast boost and deskew, send the cleaned pages into Merge, and run Compress to Size with the < 2 MB target preset to produce a single crisp submission packet.',
    tips: [
      'Password-protected (encrypted) PDFs cannot be modified until unlocked first; LocalKit surfaces an inline warning instead of failing silently.',
      'Target-size PDF compression rasterizes pages to JPEG before re-embedding—always verify small fine-print numbers at 100% zoom before submitting.',
      'Use the Extract selection controls when you only need two signature pages from a 60-page handbook.',
    ],
    relatedToolSlugs: ['pdf-form-filler', 'pdf-notes', 'image-compressor'],
    relatedGuideSlug: 'compress-images-and-pdfs-under-upload-limits',
  },
  'pdf-form-filler': {
    heading: 'Filling Interactive and Flat PDF Forms Locally Without Printing',
    overview: [
      'Job applications, HR onboarding packets, rental forms, and intake sheets frequently arrive as flat scanned PDFs without clickable inputs—or as AcroForm PDFs that lose formatting in basic viewers. LocalKit PDF Form Filler detects native AcroForm fields and scans flat pages for checkboxes, underlines, photo frames, and signature blocks.',
      'Everything happens inside your browser tab: save reusable applicant profile details locally, toggle checkboxes cleanly, insert passport photos into photo frames, draw or type signatures, and flatten everything cleanly into a standard PDF via pdf-lib.',
    ],
    steps: [
      'Drop any application or intake PDF onto the canvas; LocalKit inspects native AcroForm fields and runs local layout/OCR detection on flat pages.',
      'Fill detected text inputs and toggle checkboxes directly on the page, or click anywhere on the document to place custom text fields, checkmarks, dates, passport photos, or signatures.',
      'Adjust font size, alignment, or box bounds so answers sit neatly on printed lines without overlapping borders.',
      'Click Export Flattened PDF to burn all filled values, checkboxes, photos, and signatures permanently into a portable PDF.',
    ],
    exampleTitle: 'Example: Completing a Multi-Page Job Application With Photo and Signature',
    exampleBody:
      'Open a 3-page flat HR form, use Auto-Fill Profile to populate your name, phone, and email across matching boxes, insert a cropped ID photo into the photo rectangle, draw your signature on the last page, and download a clean flattened PDF in under two minutes.',
    tips: [
      'For flat scanned forms with faint lines or non-standard layouts, you can always place manual text, checkmark, or image overlays wherever automatic detection misses a box.',
      'Set the OCR language selector before scanning non-English forms for better field-label recognition.',
      'Saved applicant profile fields stay strictly in your browser’s localStorage and can be cleared anytime from the Local Vault.',
    ],
    relatedToolSlugs: ['pdf-merger', 'image-compressor', 'ats-resume'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'invoice-generator': {
    heading: 'Creating Multi-Currency Client Invoices Without Cloud Accounting Subscriptions',
    overview: [
      'Freelancers, consultants, and small studios need crisp, accurate invoices without handing client billing lists to monthly SaaS platforms. LocalKit Invoice Generator renders clean vector PDFs directly in your browser across three minimalist templates and 29 global currencies.',
      'It pairs with an IndexedDB client directory, reusable sender defaults, a local canvas signature pad, automatic line-item/tax/discount calculations, and seamless local handoffs from the Timesheet workspace and Image Compressor logo tool.',
    ],
    steps: [
      'Enter your business details and client contact information (or pick a returning client from your local Clients DB).',
      'Select your billing currency, sequential invoice number, issue date, and payment due date.',
      'Add itemized services, quantities, and rates—or click Send to Invoice inside Timesheet to pre-populate billable hours automatically.',
      'Download the vector PDF invoice, optionally export the due date as an .ics calendar reminder, and save a local snapshot for future records.',
    ],
    exampleTitle: 'Example: Turning a 20-Hour Consulting Sprint Into a Net-14 Invoice',
    exampleBody:
      'Track hours in Timesheet across three deliverables at $150/hr, send the billable entries directly into Invoice Generator, apply a 10% tax line, add bank transfer instructions in Notes, download the PDF, and export the due date to your calendar so follow-up never slips.',
    tips: [
      'Include explicit payment terms (e.g., Net 14) and complete transfer details on every invoice to prevent client accounting delays.',
      'Use the .ics Due Date button to put an automatic reminder on Apple Calendar, Google Calendar, or Outlook.',
      'Back up your client directory and saved invoices periodically using the Local Vault v2 JSON export on the homepage.',
    ],
    relatedToolSlugs: ['timesheet', 'expense-pack', 'contract-checklist'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'ats-resume': {
    heading: 'Formatting Clean, ATS-Readable Resumes With Live Keyword Matching',
    overview: [
      'Applicant Tracking Systems (ATS) routinely misread multi-column Canva layouts, decorative text boxes, icons, and embedded tables—causing qualified candidates to get filtered out before a recruiter reads their resume. LocalKit ATS Resume Formatter enforces a single-column, scannable hierarchy designed for both automated parsers and human hiring managers.',
      'Paste any target job description into the built-in keyword matcher to measure exact term coverage locally, edit structured sections with live paper preview, export crisp print PDFs or DOCX files, and hand your resume straight into the Cover Letter Builder.',
    ],
    steps: [
      'Start from a sample template or import an existing draft, then fill in your header, professional summary, experience bullets, education, and technical skills.',
      'Paste a target job description into the ATS Matcher panel to see matched keywords alongside high-impact missing terms.',
      'Refine bullet points with concrete metrics and natural phrasing rather than repeating keywords artificially.',
      'Export as a clean PDF or DOCX document, or click Generate Cover Letter to carry your experience directly into a tailored cover letter.',
    ],
    exampleTitle: 'Example: Tailoring an Experience Section to a Product Engineer Role',
    exampleBody:
      'Paste the job listing into the matcher, spot missing stack terms you actually used (such as TypeScript, accessibility, or CI/CD), weave them into two quantified achievement bullets, and watch keyword coverage rise from 52% to 84% while keeping the resume to one clean page.',
    tips: [
      'Lead experience bullets with action verbs and concrete numbers (percentage saved, latency reduced, team size, revenue impact).',
      'Avoid images, progress-bar skill ratings, or multi-column text boxes when applying through corporate ATS portals.',
      'Keep separate saved resume variants locally in IndexedDB for distinct job tracks (e.g., Frontend vs. Full-Stack).',
    ],
    relatedToolSlugs: ['cover-letter', 'job-tracker', 'pay-calculator'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'timesheet': {
    heading: 'Tracking Billable Hours and Converting Weekly Logs Into Invoices',
    overview: [
      'Independent contractors and agency consultants lose revenue whenever quick calls, code reviews, and revisions go unlogged. LocalKit Timesheet pairs a live stopwatch (synced safely via timestamps even when switching browser tabs) with fast manual time entry, client/project filters, and a visual weekly rollup chart.',
      'All time logs persist automatically in local IndexedDB so you can review billable vs. non-billable totals, export CSV reports, and send filtered billable sessions straight into the Invoice Generator with one click.',
    ],
    steps: [
      'Set your default currency, client, project, and hourly rate, or load the sample week to explore the rollup chart.',
      'Use Clock In / Pause / Clock Out & Log for live sessions, or add completed blocks manually with date, hours, minutes, and billable toggle.',
      'Filter entries by week or all-time, client, or project to inspect exact billable hours and dollar/currency totals.',
      'Choose Itemized or Grouped-by-Project mode and click Send to Invoice to hand off billable lines straight to Invoice Generator.',
    ],
    exampleTitle: 'Example: Billing Two Clients From One Weekly Timesheet',
    exampleBody:
      'Log 16.75 billable hours for Client A, 4.75 hours for Client B, and 1.5 non-billable internal admin hours across Monday–Friday. Filter by Client A, choose Grouped by Project, and send 16.75 hours cleanly into an itemized invoice without retyping a single line.',
    tips: [
      'Mark internal admin, prospecting, or learning blocks as non-billable so your weekly utilization stays transparent without leaking onto client invoices.',
      'Export a CSV copy alongside your invoice whenever corporate clients request detailed hourly logs.',
      'Save named weekly snapshots before clearing or archiving completed billing periods.',
    ],
    relatedToolSlugs: ['invoice-generator', 'expense-pack', 'pomodoro-timer'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'expense-pack': {
    heading: 'Packaging Receipt Photos Into Combined PDF Reports and CSV Totals',
    overview: [
      'Submitting reimbursable travel, meal, or client expenses usually means wrestling with scattered phone photos and manual spreadsheets. LocalKit Expense Report Pack lets you drop receipt images, record date, merchant, category, and amount per receipt, and compile a single combined PDF pack with a cover summary table plus a matching CSV totals file.',
      'When your expenses belong in your personal or household finances too, you can hand the report items straight into Monthly Budget Tracker via the local IndexedDB transfer bus.',
    ],
    steps: [
      'Set your report title, claimant/project metadata, and billing currency.',
      'Drop receipt images (JPG, PNG, WebP) or load items forwarded from the Receipt & Warranty Vault.',
      'Verify or enter each receipt’s date, merchant, expense category, and exact amount while checking live category subtotals.',
      'Export the combined Receipt PDF (cover summary + embedded receipt pages) and CSV spreadsheet, or send items to Budget Tracker.',
    ],
    exampleTitle: 'Example: Submitting a 3-Day Client Conference Expense Claim',
    exampleBody:
      'Drop five receipts covering airfare, hotel, transit, and client meals. Verify amounts and categories, review the auto-summed total by category, and download one clean 6-page PDF report with a cover breakdown plus a matching CSV for finance review.',
    tips: [
      'Crop dark table backgrounds out of receipt photos before bundling so printed PDF pages stay crisp and ink-friendly.',
      'Keep receipts grouped by trip or month so each exported PDF corresponds to a single reimbursement approval.',
      'Verify currency symbols before exporting if your trip involved foreign-currency charges converted on your card statement.',
    ],
    relatedToolSlugs: ['receipt-warranty-vault', 'budget-tracker', 'invoice-generator'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'split-bills': {
    heading: 'Itemized Receipt OCR Splitting and Multi-Expense Group Ledgers',
    overview: [
      'Splitting group dinners and shared trips creates headaches when taxes, service charges, discounts, shared dishes, and multiple payers collide. LocalKit Split Bills provides two connected modes in one workspace: an itemized Single Bill Splitter with local browser WASM OCR receipt scanning, and a multi-expense Group Ledger with minimal-transfer settle-up.',
      'Every calculation runs in integer minor units using the largest-remainder method so individual totals always reconcile to the exact receipt cent without missing pennies.',
    ],
    steps: [
      'Upload or photograph a paper receipt to run local OCR (selecting the receipt language if needed), paste raw receipt text, or add items manually.',
      'Add participant names (or quick-split among N people), pick who paid upfront, and toggle who shared each line item.',
      'Enter tax, service charge, tip, or discount amounts and choose Proportional (fair by item subtotal) or Equal distribution.',
      'Copy a clean chat-ready breakdown, export a PNG summary card, or switch to Group Ledger mode to track multiple expenses across a whole trip.',
    ],
    exampleTitle: 'Example: Splitting a 4-Person Dinner With 10% Service Charge and 11% Tax',
    exampleBody:
      'Scan the restaurant check, confirm the eight detected items against the printed subtotal, assign shared appetizers to all four diners and individual drinks to each person, and let proportional mode distribute the service charge and tax down to the exact unit.',
    tips: [
      'Always compare the live Diff vs Scanned badge against the printed grand total on thermal receipts—faded digits like 0/8 or 1/7 are easy to fix inline.',
      'In Group Ledger mode, choose equal, exact amounts, percentages, or weighted shares per expense and settle the entire trip in the fewest transfers.',
      'Saved bills and ledgers stay in your local IndexedDB history and can be backed up from the homepage Local Vault.',
    ],
    relatedToolSlugs: ['rent-splitter', 'percent-calculator', 'budget-tracker'],
    relatedGuideSlug: 'split-restaurant-bill-fairly',
  },
  'cover-letter': {
    heading: 'Drafting Targeted Cover Letters Matched to Job Descriptions',
    overview: [
      'Writing a tailored cover letter from scratch for every job application eats up hours, yet generic templates fail to highlight relevant skills. LocalKit Cover Letter Builder pulls structured experience directly from your saved LocalKit ATS Resume (via local handoff or IndexedDB) and cross-matches it against any pasted job description.',
      'Switch between Direct, Formal, and Startup tones, edit all three structured paragraphs cleanly with live page preview, and export print-ready PDFs or DOCX files—all locally in your browser.',
    ],
    steps: [
      'Load your resume data automatically via Generate Cover Letter from ATS Resume, pick a saved local resume, or enter your background details directly.',
      'Paste the target company name, role title, hiring manager (if known), and job description.',
      'Review matched skills and pick a tone preset (Direct, Formal, or Startup) to draft your opening, achievement proof, and closing paragraphs.',
      'Customize the wording in your own voice and export as a clean PDF or DOCX document.',
    ],
    exampleTitle: 'Example: Adapting One Resume Into a Startup Product Role Letter',
    exampleBody:
      'Load your saved resume, paste a seed-stage startup role description, switch tone to Startup, weave two highlighted achievements from the keyword match into the middle paragraph, and export a concise 280-word one-page letter.',
    tips: [
      'Keep cover letters under 350 words—three sharp paragraphs beat a full-page essay almost every time.',
      'Replace generic claims ("I am a fast learner") with one concrete project outcome connected to the company’s immediate needs.',
      'Track every submitted resume and cover letter pairing inside the Job Application Tracker.',
    ],
    relatedToolSlugs: ['ats-resume', 'job-tracker', 'pay-calculator'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'job-tracker': {
    heading: 'Managing Job Applications Across Table and Kanban Views Locally',
    overview: [
      'During an active job search, losing track of which company requires a follow-up, what salary range was discussed, or when a screening interview is scheduled costs real offers. LocalKit Job Application Tracker organizes every role locally in IndexedDB with switchable Table and 6-stage Kanban Pipeline views.',
      'Automatic Overdue and Due Soon badges flag follow-up dates, .ics calendar exports put interviews directly on your schedule, and when you receive an offer you can send it straight to the Contract Checklist for redline review.',
    ],
    steps: [
      'Click Add Application (or Load Sample Pipeline to preview the board) and enter company, role title, location/remote mode, salary range, status, and follow-up date.',
      'Switch between Table View for dense filtering/search and Kanban Pipeline (Wishlist, Applied, Screening, Interview, Offer, Rejected) to visualize funnel conversion.',
      'Export upcoming follow-ups or interviews as .ics calendar files or back up your pipeline to CSV.',
      'When an application reaches Offer stage, use the local handoff button to audit your employment agreement in Contract Checklist.',
    ],
    exampleTitle: 'Example: Staying on Top of 12 Active Interview Loops',
    exampleBody:
      'Tag each role with a follow-up date five business days after applying or interviewing. Overdue badges float stalled applications immediately, while exporting interviews to .ics ensures zero missed screening calls.',
    tips: [
      'Record salary bands, recruiter names, and technical interview topics in Notes right after each call while details are fresh.',
      'Compare two competing offers objectively using the Take-Home Pay Calculator before negotiating.',
      'Export periodic backups from the homepage Local Vault if you track a multi-month job search.',
    ],
    relatedToolSlugs: ['ats-resume', 'cover-letter', 'pay-calculator'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'pay-calculator': {
    heading: 'Estimating Net Take-Home Pay and Comparing Competing Job Offers',
    overview: [
      'Headline annual salaries rarely tell the whole story once overtime multipliers, effective tax rates, pre-tax retirement contributions, and post-tax health insurance or fixed deductions are factored in. LocalKit Take-Home Pay Calculator translates Annual, Monthly, or Hourly compensation into a complete net pay breakdown across six time horizons.',
      'Because tax codes vary widely by country and filing status, the calculator never invents statutory tax brackets—you enter your explicit effective tax rate and deductions, with editable templates (including full-time salaried and part-time student hourly presets) and side-by-side Offer A vs. Offer B comparison.',
    ],
    steps: [
      'Choose your currency and input basis (Annual, Monthly, or Hourly), then enter base pay, hours per week, and working weeks per year.',
      'Add optional monthly overtime hours with a 1.5× or 2× multiplier, your estimated effective tax rate %, and any pre-tax or post-tax deductions.',
      'Inspect the Net vs. Gross breakdown bar and full conversion table (Annual, Monthly, Bi-Weekly, Weekly, Daily, and Effective Hourly).',
      'Enable Offer A vs. Offer B comparison to quantify exact annual and monthly net pay deltas, or export CSV and PNG summary cards.',
    ],
    exampleTitle: 'Example: Comparing $95,000 Salaried vs. $52/hr Contract Pay',
    exampleBody:
      'Enter Offer A at $95,000/yr (22% effective tax, 5% pre-tax retirement) and Offer B at $52/hr × 40h × 48 billable weeks (27% effective self-employment tax, $400/mo post-tax health insurance) to see the true monthly net difference rather than comparing raw top-line numbers.',
    tips: [
      'All outputs are deterministic estimates based strictly on the rates you enter—verify final withholdings with local tax guidance or payroll statements.',
      'Remember to reduce working weeks per year (e.g., 48 instead of 52) when evaluating hourly contracts without paid vacation.',
      'Pair your net monthly take-home estimate with the Monthly Budget Tracker to test housing affordability.',
    ],
    relatedToolSlugs: ['budget-tracker', 'job-tracker', 'loan-calculator'],
    relatedGuideSlug: 'reducing-balance-vs-flat-rate-loans',
  },
  'vcard-qr': {
    heading: 'Generating Offline vCard 3.0 Digital Business Cards and Printable QR Sheets',
    overview: [
      'Paper business cards get misplaced and cloud link-in-bio services require cellular signal and recurring accounts just to share a phone number. LocalKit vCard & QR Contact Card encodes your details into the open vCard 3.0 standard directly inside a scannable QR code—meaning any modern iPhone or Android camera can save your contact offline with zero internet required.',
      'Customize QR foreground/background colors with live WCAG contrast verification, download .vcf files plus crisp PNG/SVG QR graphics, and generate print-ready contact cards locally.',
    ],
    steps: [
      'Fill in your Full Name, Job Title, Company, Phone, Email, Website, LinkedIn/GitHub URL, City, and short Bio (or click Load Sample Contact).',
      'Preview the monochrome digital business card and live QR code side by side on the workbench canvas.',
      'Optionally customize QR colors while watching the WCAG contrast badge to ensure reliable camera scanning in dim conference rooms.',
      'Download the .vcf contact file, export the QR as PNG or SVG, or print a multi-card sheet.',
    ],
    exampleTitle: 'Example: Conference Networking With Zero Signal Dependency',
    exampleBody:
      'Create a high-contrast black-on-white vCard QR containing your name, role, work email, and portfolio URL. Save the PNG to your phone lock screen or badge insert so anyone can scan and save your full contact card instantly without Wi-Fi.',
    tips: [
      'Keep your bio concise—shorter vCard payloads produce lower-density QR grids that scan much faster from arm’s length.',
      'Always keep a dark foreground on a light background (at least 4.5:1 contrast ratio) and test with your phone camera before printing cards.',
      'Need Wi-Fi, URL, email, SMS, or geo QR codes instead? Use the dedicated QR Code Generator & Scanner.',
    ],
    relatedToolSlugs: ['qr-generator', 'ats-resume', 'invoice-generator'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'contract-checklist': {
    heading: 'Scanning Freelance Contracts, NDAs, and Tenancy Leases Locally',
    overview: [
      'Dense employment agreements, freelance Master Services Agreements (MSAs), NDAs, and residential leases often bury consequential terms—broad IP assignment, non-competes, automatic lock-in renewals, Net 60 payment windows, or non-refundable deposit clauses—inside pages of boilerplate.',
      'LocalKit Contract & Lease Checklist runs deterministic local rule matchers across pasted text or locally extracted PDF text (via pdfjs-dist), highlighting matched clauses by severity (High, Medium, Review) with plain-English negotiation questions. It is an automated local keyword checklist—not legal advice.',
    ],
    steps: [
      'Select your document rule set: Employment, Freelance & NDA (8 core rules) or Lease & Tenancy (10 tenancy rules).',
      'Paste contract text directly, drop a local PDF to extract text in browser memory, or load a fictional sample MSA or lease.',
      'Review the risk summary meter and click any flagged item to jump straight to the highlighted clause and plain-English review questions.',
      'Optionally add custom keyword rules for terms you care about and export a Markdown or printable redline checklist.',
    ],
    exampleTitle: 'Example: Auditing a Freelance MSA Before Signing',
    exampleBody:
      'Drop a 6-page client PDF into the scanner. The checklist immediately flags Net 60 payment terms, a broad "all inventions" work-for-hire IP clause, and unilateral termination without notice—giving you three specific questions to send back before kickoff.',
    tips: [
      'Keyword scanners catch common phrasing patterns, not subtle legal loopholes or missing clauses—always consult a qualified lawyer for binding high-stakes agreements.',
      'Scanned image-only PDFs contain no embedded text layer; run OCR or copy text first if extraction returns empty.',
      'You can stage an offer directly from Job Application Tracker into Contract Checklist for quick pre-signing review.',
    ],
    relatedToolSlugs: ['job-tracker', 'rent-splitter', 'pdf-merger'],
    relatedGuideSlug: 'freelance-invoicing-timesheet-expense-workflow',
  },
  'flashcards': {
    heading: 'Studying With Real SM-2 Spaced Repetition Flashcards Offline',
    overview: [
      'Spaced repetition is one of the highest-leverage study techniques for technical terminology, language vocabulary, anatomy, and exam formulas. LocalKit Flashcards implements the classic SM-2 scheduling algorithm locally in IndexedDB—tracking ease factor, interval days, repetition count, and exact next-due timestamps for every card.',
      'Switch cleanly between Study Mode (keyboard shortcuts Space to flip and 1–4 for Again/Hard/Good/Easy with next-interval previews) and Deck Editor (quick bulk Front | Back import and Anki-compatible TSV/CSV import and export).',
    ],
    steps: [
      'Create a deck, load the sample CS Algorithms deck, import an Anki TSV/CSV file, or send extracted notes directly from PDF → Study Notes.',
      'Add atomic question-and-answer cards individually or paste dozens at once using Front | Back formatting.',
      'Switch to Study Mode, press Space to reveal each answer, and rate recall with keys 1 (Again), 2 (Hard), 3 (Good), or 4 (Easy).',
      'Return daily to clear your due queue and export backups via Anki TSV/CSV or the homepage Local Vault.',
    ],
    exampleTitle: 'Example: Turning a 20-Page Lecture PDF Into Daily 10-Minute Recall',
    exampleBody:
      'Extract key definitions in PDF → Study Notes, click Send to Flashcards, refine 15 cards into short question prompts, and clear your due queue every morning during a single Pomodoro block.',
    tips: [
      'Keep each card focused on one fact, formula, or distinction so you can grade recall unambiguously.',
      'Be honest with the Again (1) button—resetting a shaky card early prevents exam-week surprises.',
      'Export Anki-compatible TSV/CSV whenever you want to move decks into desktop or mobile Anki.',
    ],
    relatedToolSlugs: ['pdf-notes', 'pomodoro-timer', 'deadlines'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'citations': {
    heading: 'Formatting APA 7th, MLA 9th, Harvard, and Chicago Bibliographies Locally',
    overview: [
      'Formatting citations by hand across research papers wastes time and introduces tiny punctuation or italicization mistakes. LocalKit Citation Formatter stores structured source metadata in local IndexedDB across five source types (Journal Article, Book, Website, Conference Paper, and Video/Lecture) and renders properly italicized references plus matching in-text citations live.',
      'Switch instantly among APA 7th, MLA 9th, Harvard, and Chicago styles, copy single references, export BibTeX for LaTeX workflows, or generate a double-spaced DOCX references page with hanging indents.',
    ],
    steps: [
      'Select the source type and enter structured fields: author first/last names (add multiple rows as needed), publication year, title, container/journal, volume/issue/pages, publisher, and DOI/URL.',
      'Switch between APA 7th, MLA 9th, Harvard, and Chicago to inspect both the formatted bibliography entry and in-text citation.',
      'Add each verified source to your alphabetical Bibliography List stored locally in IndexedDB.',
      'Copy formatted entries, export a .bib BibTeX file, or download a formatted References .docx document.',
    ],
    exampleTitle: 'Example: Switching a 14-Source Term Paper From APA 7th to MLA 9th',
    exampleBody:
      'Enter your 14 books, journal articles, and websites once in structured form. When a second seminar requests MLA 9th instead of APA 7th, toggle the style selector once and export an updated hanging-indent References DOCX in seconds.',
    tips: [
      'Always enter clean sentence case or title case consistently and verify proper nouns/acronyms after switching styles.',
      'Double-check university-specific Harvard house rules, as small punctuation conventions vary between institutions.',
      'Include full DOI URLs (https://doi.org/...) for modern journal articles whenever available.',
    ],
    relatedToolSlugs: ['pdf-notes', 'gpa-calculator', 'deadlines'],
    relatedGuideSlug: 'citation-styles-apa-mla-harvard-chicago',
  },
  'gpa-calculator': {
    heading: 'Solving Course Weighted Grades, Final Exam Targets, and Universal GPAs',
    overview: [
      'Before finals week, every student wants clear answers to three questions: What is my current weighted course grade? What score do I need on the final exam to hit an A or pass? And what semester GPA do I need to reach a target cumulative GPA? LocalKit Grade & GPA Solver handles all three inside one offline workbench.',
      'It supports universal grading scales worldwide—4.0 (US/ID), 4.3, 5.0, German 1.0–5.0, UK Honours, Australian 7.0, and 100% percentage scales—alongside multi-semester local history, CSV exports, and Pro PNG summary cards.',
    ],
    steps: [
      'In Course Weighted Grade, enter each syllabus component (Assignments, Lab, Midterm, Final) with its percentage weight and score; watch the weight-sum check ensure totals reach 100%.',
      'In Final Exam Solver ("What Do I Need?"), input your current grade, final exam weight %, and desired course score to see the exact required score and feasibility rating.',
      'In GPA & Target Planner, select your institution’s scale, enter courses with credits and grades, and optionally add prior cumulative GPA and completed credits.',
      'Use the Target GPA Reverse Solver to calculate the exact average GPA needed across remaining credits, then save semesters or export CSV/PNG summaries.',
    ],
    exampleTitle: 'Example: Finding the Exact Final Exam Score Needed for an 85% Course Grade',
    exampleBody:
      'With an 81% average across 70% of the syllabus and a 30% final exam remaining, the solver computes (85 − 81 × 0.70) ÷ 0.30 = 94.33%—immediately flagging it as a Stretch goal so you can plan study time realistically.',
    tips: [
      'Verify whether your university rounds letter grades or uses institution-specific grade-point cutoffs before relying on borderline GPA totals.',
      'Watch for weight-sum warnings in Course Weighted Grade if extra-credit items push totals above 100%.',
      'Pair weak courses with a focused Deadlines board and SM-2 Flashcards schedule before exam month.',
    ],
    relatedToolSlugs: ['deadlines', 'timetable-planner', 'flashcards'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'deadlines': {
    heading: 'Tracking Course Deadlines With an Integrated Task-Attached Pomodoro Timer',
    overview: [
      'Assignments, lab reports, and project milestones slip when syllabus dates live in separate PDFs and focus sessions happen without task accountability. LocalKit Assignment Deadline Board combines a color-coded local IndexedDB task board with a docked Pomodoro timer that increments completed focus blocks directly on the active assignment.',
      'Live countdown badges highlight Urgent and Overdue items, filters slice by course or status, and .ics calendar export pushes deadlines cleanly to your phone or desktop calendar.',
    ],
    steps: [
      'Add assignments with title, course tag/color, due date and time, priority, estimated Pomodoros, and status (or click Load Sample Deadlines).',
      'Filter by course, status, or Urgent Only to focus immediately on what is due next.',
      'Click Focus on any task to run a configurable work/break Pomodoro timer with a procedural Web Audio completion chime and automatic Pomodoro counting.',
      'Export single deadlines or a bulk semester .ics schedule to your calendar app.',
    ],
    exampleTitle: 'Example: Breaking a 6-Pomodoro Research Paper Into Daily Sessions',
    exampleBody:
      'Add "Systems Paper Draft" due Friday at 23:59 with an estimate of 6 Pomodoros. Run two 25-minute Focus sessions on Tuesday, two on Wednesday, and two on Thursday—watching the task’s completed counter climb to 6/6 well ahead of the deadline.',
    tips: [
      'Estimate Pomodoros slightly conservatively (add 25% buffer for formatting, citations, and submission checks).',
      'Mark completed tasks Done rather than deleting them immediately if you want an accurate count of finished Pomodoros.',
      'Want a distraction-free standalone focus clock without a task board? Open the Standalone Focus Timer.',
    ],
    relatedToolSlugs: ['pomodoro-timer', 'timetable-planner', 'flashcards'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'pdf-notes': {
    heading: 'Extracting Structured Study Outlines From Lecture PDFs Locally',
    overview: [
      'Reading 80-page lecture slide decks or academic papers before an exam makes it hard to distill core definitions and takeaways without uploading copyrighted course materials to cloud AI tools. LocalKit PDF → Study Notes Extractor parses text page by page inside your browser using pdfjs-dist and scores candidate sentences deterministically.',
      'Using term frequency / inverse sentence frequency, heading detection, definition cue patterns ("is defined as", "refers to"), and sentence-length scoring, it tags every takeaway with its exact source page ([p. X]) so you can curate a clean 1-page study outline and even send selected points straight to Flashcards.',
    ],
    steps: [
      'Drop any text-based lecture PDF (or click Load Sample Lecture PDF) to extract and score sentences locally.',
      'Adjust compression density (Concise 15%, Balanced 30%, or Detailed 50%) and search or filter by page.',
      'Click extracted sentences to toggle inclusion in your outline, or add custom summary takeaways of your own.',
      'Copy or download Markdown, print a 1-page cheat sheet, export a formatted DOCX sheet, or click Send to Flashcards.',
    ],
    exampleTitle: 'Example: Distilling a 12-Page Chapter Into a 1-Page Exam Sheet',
    exampleBody:
      'Load your textbook chapter PDF, select Concise 15%, filter out administrative syllabus pages, toggle on key definition sentences with [p. X] citations, and print a single-page review sheet or convert those points into 12 SM-2 flashcards.',
    tips: [
      'Extractive scoring works best on digital text-layer PDFs; image-only scanned PDFs need embedded text first.',
      'Always review extracted takeaways alongside original diagrams and equations from the source pages ([p. X]).',
      'Sending curated takeaways directly to Flashcards turns passive reading into active spaced recall.',
    ],
    relatedToolSlugs: ['flashcards', 'citations', 'pdf-merger'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'css-animator': {
    heading: 'Designing Smooth CSS Keyframes and Tailwind Animations Visually',
    overview: [
      'Tweaking cubic-bezier curves, keyframe stops, transform offsets, and Tailwind utility configs by blind trial-and-error slows down front-end polish. LocalKit CSS & Tailwind Animation Studio gives developers an interactive live preview stage with real-time keyframe controls, easing presets, and clean copyable CSS + Tailwind output.',
      'Test timing, iteration counts, direction, fill modes, and transform properties visually before pasting production-ready code straight into your stylesheet or component.',
    ],
    steps: [
      'Start from a built-in motion preset or create a custom keyframe sequence from scratch.',
      'Adjust duration, delay, easing curve, scale, translate, rotate, and opacity stops while inspecting the live preview stage.',
      'Toggle playback speed, loop direction, and dark/light backgrounds to check visual polish.',
      'Copy the generated pure CSS @keyframes snippet or Tailwind configuration directly into your project.',
    ],
    exampleTitle: 'Example: Building a Subtle 240ms Modal Entrance Transition',
    exampleBody:
      'Configure a 240ms ease-out keyframe moving from opacity 0 and translateY(8px) scale(0.98) to opacity 1 and translateY(0) scale(1), verify smoothness on the live stage, and copy the clean CSS snippet without bloated animation libraries.',
    tips: [
      'Stick to GPU-composited properties (transform and opacity) instead of animating width, top, or margin for smooth 60fps performance.',
      'Keep micro-interactions crisp (150ms–300ms); longer animations quickly feel sluggish in productivity apps.',
      'Always respect users’ prefers-reduced-motion media query in production stylesheets.',
    ],
    relatedToolSlugs: ['text-toolbox', 'image-compressor', 'qr-generator'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'budget-tracker': {
    heading: 'Managing Monthly Budgets, Category Limits, and CSV Imports Locally',
    overview: [
      'Personal banking data is among the most sensitive information you own, yet most budgeting apps require linking live bank credentials to remote aggregators. LocalKit Monthly Budget & Expense Tracker keeps every transaction, income target, recurring bill template, and category limit strictly inside your browser’s IndexedDB.',
      'Navigate month by month, optionally roll over unspent category limits, import local bank CSV files through a preview-and-mapping step with duplicate detection, export monthly CSVs or Pro PNG summary cards, and generate .ics reminders for recurring bills.',
    ],
    steps: [
      'Set your budget name, currency (29 global currencies supported), monthly income target, and per-category spending limits—or click Demo to inspect a fictional month.',
      'Log income and expenses inline, apply saved Recurring Bill templates to the active month with one click, or import a local bank CSV with explicit column mapping.',
      'Track category utilization bars, net remaining cash, and savings rate as transactions update in real time.',
      'Save your budget locally, export CSV reports or .ics bill due-date reminders, and back up your data via the Local Vault.',
    ],
    exampleTitle: 'Example: Importing a Monthly Card Statement CSV Without Duplicates',
    exampleBody:
      'Upload a downloaded statement CSV, map Date, Description, and Debit/Credit columns in the preview panel, enable duplicate skipping so already-logged transactions are ignored, review the valid/invalid row counts, and commit cleanly in one click.',
    tips: [
      'Date-only YYYY-MM-DD entries are parsed strictly as local calendar dates so transactions never shift across months due to UTC offsets.',
      'Use Rollover Unspent Limits carefully—enable it for sinking funds (groceries, clothing) and keep it off if you prefer a strict fresh monthly reset.',
      'You can also receive categorized business or travel expenses directly from Expense Report Pack.',
    ],
    relatedToolSlugs: ['expense-pack', 'rent-splitter', 'loan-calculator'],
    relatedGuideSlug: 'reducing-balance-vs-flat-rate-loans',
  },
  'rent-splitter': {
    heading: 'Splitting Household Rent and Utilities Fairly With Roommates',
    overview: [
      'Shared apartments rarely have identical bedrooms, and roommates frequently move in mid-month or share internet equally while splitting electricity differently. LocalKit Rent & Utilities Splitter models your full household billing period locally—supporting Equal, Room Area, Proportional Income, and Custom Exact/Weighted rent modes alongside per-utility rules.',
      'Built-in move-in/move-out proration calculates exact active days per resident and reconciles every total to the minor unit so roommates always see transparent, verifiable math.',
    ],
    steps: [
      'Choose your currency, billing period dates, and total monthly rent, then add each household member.',
      'Pick a rent split method (Equal, By Room Area, By Monthly Income, or Custom Exact/Weight) and enter room sizes, incomes, or move-in/out dates if prorating.',
      'Add recurring utilities (electricity, water, fiber internet, trash) and assign each utility its own split mode or designated payer.',
      'Check that allocations reconcile cleanly to 100%, copy a chat-ready summary, export CSV or .ics rent due reminders, or save the household locally.',
    ],
    exampleTitle: 'Example: Weighting 3 Bedrooms by Square Footage With Equal Internet',
    exampleBody:
      'Split $2,400 rent across three bedrooms (180 sq ft, 140 sq ft, and 120 sq ft) using Room Area weighting while keeping the $60 fiber internet bill split strictly 3-ways ($20 each)—producing exact reconciled monthly totals for every roommate.',
    tips: [
      'Agree on the formula (especially how shared bathrooms or parking spots are weighted) in writing before lease move-in day.',
      'If a roommate moves in on the 11th of a 30-day month, set their active window to 20 days to prorate automatically without spreadsheet errors.',
      'Review landlord deposit, repair, and notice clauses using the Lease & Tenancy rule set inside Contract Checklist.',
    ],
    relatedToolSlugs: ['split-bills', 'budget-tracker', 'contract-checklist'],
    relatedGuideSlug: 'rent-and-utilities-splitting-methods',
  },
  'loan-calculator': {
    heading: 'Calculating Reducing-Balance EMIs, Flat-Rate Installments, and Offer Comparisons',
    overview: [
      'Comparing mortgages, car loans, student loans, and consumer installment plans is notoriously tricky because lenders mix reducing-balance (amortizing) interest with flat-rate or fixed-fee financing. LocalKit Loan & EMI Calculator computes exact monthly payments, total interest, total repayment, and complete month-by-month amortization schedules locally.',
      'Compare up to three financing offers side by side, model extra monthly principal payments, export full schedules to CSV, generate payment due-date .ics events, and evaluate every offer on total cash cost. All figures are educational estimates.',
    ],
    steps: [
      'Select your currency, loan amount, annual interest rate %, term (months or years), and start date.',
      'Choose Reducing Balance (standard amortizing EMI) or Flat Rate (interest computed on original principal) and optionally enter an extra monthly payment.',
      'Inspect the monthly payment, total interest, payoff date, and collapsible month-by-month principal/interest amortization table.',
      'Add up to three scenarios to compare competing offers side by side, or export the schedule as CSV, .ics payment reminders, or a PNG summary card.',
    ],
    exampleTitle: 'Example: Exposing the Real Cost of a 9% Flat-Rate Auto Loan',
    exampleBody:
      'Compare Offer A ($15,000 at 9% Reducing Balance for 48 months → $373.28/mo, $2,917.24 interest) against Offer B ($15,000 at 9% Flat Rate for 48 months → $425.00/mo, $5,400.00 interest). Side-by-side comparison immediately reveals $2,482.76 in hidden extra cost.',
    tips: [
      'Zero-percent (0%) financing offers work accurately too—compare them against any upfront origination or admin fees.',
      'Calculations assume standard monthly compounding and exclude lender-specific insurance, taxes, or prepayment penalties unless modeled separately.',
      'Always verify your final loan disclosure statement from the lender before signing.',
    ],
    relatedToolSlugs: ['pay-calculator', 'budget-tracker', 'percent-calculator'],
    relatedGuideSlug: 'reducing-balance-vs-flat-rate-loans',
  },
  'qr-generator': {
    heading: 'Creating Offline Wi-Fi, URL, Email, SMS, and Geo QR Codes (Plus Browser Scanner)',
    overview: [
      'Many online QR generators route your links through proprietary tracking redirects that expire unless you pay a monthly subscription. LocalKit QR Code Generator encodes static, permanent payloads directly into standard QR matrices locally in your browser—meaning generated codes never expire and never track scans.',
      'Create properly escaped Wi-Fi credentials, URLs, plain text, mailto emails, SMS, phone, or geo-coordinate codes with custom colors, WCAG contrast checking, error-correction levels, PNG/SVG export, and camera/image scanning in browsers supporting BarcodeDetector.',
    ],
    steps: [
      'Choose a payload type (URL, Text, Wi-Fi, Email, SMS, Phone, or Geo) and fill in the required fields.',
      'Customize size, error correction level (L/M/Q/H), optional caption label, and foreground/background colors while checking contrast.',
      'Download a crisp PNG or scalable vector SVG, or copy the raw encoded payload string.',
      'Switch to Scan QR mode on compatible browsers to decode QR codes via webcam or local image upload without uploading photos.',
    ],
    exampleTitle: 'Example: Printing a Guest Wi-Fi QR Code With Special Characters',
    exampleBody:
      'Enter your SSID and WPA password containing semicolons or colons; LocalKit automatically applies standard Wi-Fi QR backslash escaping so iOS and Android cameras join the network reliably on the first scan.',
    tips: [
      'Wi-Fi passwords are excluded automatically when saving local presets so network secrets are not stored in plaintext.',
      'Use Error Correction H (30%) when printing QR codes on physical signs or stickers that may get scuffed.',
      'Built-in camera/image scanning relies on the browser’s native BarcodeDetector API and clearly informs you if your current browser does not expose it.',
    ],
    relatedToolSlugs: ['vcard-qr', 'password-generator', 'image-compressor'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'unit-converter': {
    heading: 'Converting Across 13 Physical, Cooking, and Data-Storage Measurement Systems',
    overview: [
      'Whether you are converting recipe cups to grams/milliliters, engineering pressures, megabytes vs. mebibytes, or Fahrenheit to Celsius, juggling ad-cluttered single-unit pages slows down everyday work. LocalKit Unit Converter runs a deterministic pure-TypeScript conversion engine covering 13 measurement categories with simultaneous multi-unit output.',
      'Temperature uses exact affine formulas rather than simple ratios, cooking notes distinguish US customary from metric volume conventions, and data storage explicitly separates decimal SI units (KB/MB/GB) from binary IEC units (KiB/MiB/GiB).',
    ],
    steps: [
      'Pick one of the 13 categories (Length, Mass, Temperature, Area, Volume, Cooking, Data Storage, Speed, Time, Pressure, Energy, Angle, Fuel Economy).',
      'Type any numeric value (both dot and comma decimals are normalized safely) and select your source and target units.',
      'Scan the live All-Units Board to see simultaneous conversions across every unit in that category, adjust decimal precision, or swap units in one click.',
      'Pin frequently used unit pairs to local Favorites or copy exact values directly to your clipboard.',
    ],
    exampleTitle: 'Example: Comparing 512 GB Drive Spec (Decimal) vs. OS Reported GiB (Binary)',
    exampleBody:
      'Switch to Data Storage, enter 512 Gigabytes (GB, 10⁹ bytes), and read off 476.8372 Gibibytes (GiB, 2³⁰ bytes) immediately—explaining why a new 512 GB SSD shows ~477 GiB in Windows Explorer.',
    tips: [
      'Negative temperatures (such as −40°C = −40°F) and Kelvin absolute zero are handled accurately with affine conversions.',
      'In Cooking volume conversions, remember that US legal/customary cups (~236.59 mL) differ slightly from metric cups (250 mL).',
      'Favorites persist locally in your browser and are included in Local Vault backups.',
    ],
    relatedToolSlugs: ['currency-converter', 'percent-calculator', 'date-calculator'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'currency-converter': {
    heading: 'Offline Manual-Rate Multi-Currency Conversion Across 29 Global Currencies',
    overview: [
      'When traveling offline, quoting fixed contract exchange rates, or working with bank-locked wire rates, live mid-market widgets often disagree with the actual rate your bank or invoice uses. LocalKit Offline Currency Converter supports 29 global currencies using user-entered manual exchange rates persisted locally on your device.',
      'Rates are never fetched from third-party APIs—so conversions work strictly from your exact configured rate table, show clear inverse rates and last-updated timestamps, and respect currency minor-unit formatting (e.g., zero decimals for IDR and JPY).',
    ],
    steps: [
      'Select your base currency, enter or edit your exact bank/contract exchange rates in the local Rate Table, or load clearly labeled editable example rates to explore.',
      'Choose From and To currencies and enter an amount to see instant cross-conversion plus the exact inverse rate.',
      'Scan the Multi-Currency Quick List to view your entered amount across multiple currencies simultaneously.',
      'Copy formatted outputs or swap directions anytime; your manual rate table saves automatically in localStorage.',
    ],
    exampleTitle: 'Example: Locking a Fixed Client FX Rate for Quarterly Consulting Quotes',
    exampleBody:
      'Set your contract’s agreed USD → EUR rate to 0.9200 and USD → IDR rate to 16,250 in the local rate table. Every quote and expense conversion stays consistent with your signed agreement without fluctuating mid-market noise.',
    tips: [
      'Rates are entered manually and stored on your device—they are not live market feeds. Update your rate table before making financial decisions.',
      'Cross-conversions compute cleanly through your chosen base currency so editing one rate updates every derived pair.',
      'Use the same 29 global currencies seamlessly inside Invoice Generator, Split Bills, Budget Tracker, and Loan Calculator.',
    ],
    relatedToolSlugs: ['unit-converter', 'percent-calculator', 'split-bills'],
    relatedGuideSlug: 'split-restaurant-bill-fairly',
  },
  'percent-calculator': {
    heading: 'Solving Percentages, Reverse Discounts, Tips, Sales Tax, and Markup vs. Margin',
    overview: [
      'Percentage errors are surprisingly costly: a 25% markup is not a 25% profit margin, stacked 20% + 10% discounts equal 28% off (not 30%), and finding the pre-sale price from a discounted tag requires reverse-percentage division rather than multiplication. LocalKit Percent, Discount, Tip & Markup Calculator groups every everyday percentage mode into one clean utility.',
      'Every mode displays the explicit mathematical formula alongside exact minor-unit rounded currency results, plus copyable breakdowns and Pro PNG summary cards.',
    ],
    steps: [
      'Choose your mode: Basic % (X% of Y, X is what % of Y, % change), Discount & Stacked/Reverse Discount, Tip & Split, Sales Tax Add/Remove, or Markup vs. Margin.',
      'Enter your known amounts and percentages (never relying on hidden hardcoded regional tax rates).',
      'Review the instant breakdown, formula explanation, and per-person rounded totals where applicable.',
      'Copy the formatted calculation summary or export a shareable PNG result card.',
    ],
    exampleTitle: 'Example: Why 50% Markup Equals 33.33% Gross Margin',
    exampleBody:
      'Enter a product cost of $100 and selling price of $150 in Markup vs. Margin mode. Profit is $50: Markup is $50 ÷ $100 = 50.00%, whereas Gross Margin is $50 ÷ $150 = 33.33%—helping freelancers and sellers price accurately without shrinking margins.',
    tips: [
      'Stacked discounts (e.g., 20% off followed by an extra 10% coupon) multiply multiplicatively (0.80 × 0.90 = 0.72, or 28% total off) and are order-independent.',
      'Use Reverse Discount when a receipt shows the final sale price and discount % and you need the original retail price.',
      'For full multi-item dinner receipts with shared dishes, open Split Bills.',
    ],
    relatedToolSlugs: ['split-bills', 'loan-calculator', 'unit-converter'],
    relatedGuideSlug: 'split-restaurant-bill-fairly',
  },
  'date-calculator': {
    heading: 'Calculating Exact Ages, Business Days, Date Offsets, and .ics Countdowns',
    overview: [
      'Counting calendar days manually across leap years, varying month lengths, Daylight Saving Time changes, and custom local holidays easily produces off-by-one errors. LocalKit Date & Age Calculator parses YYYY-MM-DD inputs strictly as local calendar dates and computes day counts via integer UTC day numbers so DST transitions never introduce drift.',
      'Switch between Exact Age (with next-birthday countdown), Date Difference & Business Days (configurable weekend days + persisted local holiday list), Add/Subtract Duration (with explicit month-end clamping notes), and live Target Countdowns with .ics export.',
    ],
    steps: [
      'Pick your mode: Exact Age, Date Diff & Business Days, Add / Subtract Duration, or Target Countdown.',
      'Enter calendar dates directly without worrying about timezone shifts.',
      'In Business Days mode, toggle your region’s weekend days (e.g., Sat/Sun or Fri/Sat) and add custom local public holidays that persist in browser storage.',
      'Copy formatted summaries or export target deadlines directly to an .ics calendar file with a custom reminder alarm.',
    ],
    exampleTitle: 'Example: Counting Working Days for a 30-Day Contract Notice Period',
    exampleBody:
      'Set Start Date and End Date in Date Diff mode, keep Saturday and Sunday marked as weekends, add two national public holidays in the local holiday list, and get the exact calendar days, weeks, and working business days immediately.',
    tips: [
      'Adding 1 month to January 31 clamps cleanly to February 28 (or February 29 in leap years) and displays an explicit clamping notice.',
      'Custom holiday lists are saved locally and automatically included in Local Vault v2 JSON backups.',
      'To track multiple exams, visa renewals, and bills simultaneously, use Countdowns & Event Reminders.',
    ],
    relatedToolSlugs: ['countdown-reminders', 'deadlines', 'timetable-planner'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'text-toolbox': {
    heading: 'Cleaning, Transforming, Diffing, and Previewing Text & Markdown Locally',
    overview: [
      'Developers, writers, and analysts constantly need quick text utilities—stripping duplicate lines, converting variable casing, comparing two config files, counting words, or checking Markdown formatting—without pasting proprietary text into external web servers. LocalKit Text Toolbox runs every operation in local memory with bounded undo/redo history.',
      'It includes a deterministic line-based diff checker, multi-format case converters, line sorting/deduplication, find & replace, and a safe client-side Markdown preview renderer that renders raw HTML strictly as escaped text to prevent XSS.',
    ],
    steps: [
      'Paste or type your source text (or load sample text) into the editor stage.',
      'Use one-click transforms for Case Conversion (camelCase, snake_case, kebab-case, Title Case, UPPER, lower), Sort Lines, Remove Duplicates, Trim Empty Lines, or Find & Replace.',
      'Switch to Diff Checker to compare Original vs. Modified text line by line, or open Markdown Preview to verify headings, lists, links, and code fences safely.',
      'Undo/redo edits cleanly, copy results, or export .txt / .md files locally.',
    ],
    exampleTitle: 'Example: Deduplicating and Sorting a 400-Line Email or Tag List',
    exampleBody:
      'Paste a raw exported list with blank lines, trailing spaces, and duplicate entries. Click Trim & Remove Empty Lines, toggle Case-Insensitive Deduplicate, and click Sort A–Z—producing a clean, unique list in three clicks.',
    tips: [
      'Reading time estimates use a standard ~200 words-per-minute approximation labeled directly in the stats bar.',
      'Markdown Preview supports core formatting safely without executing embedded <script> or inline HTML event handlers.',
      'Very large diff inputs show a size guard warning so browser rendering stays responsive.',
    ],
    relatedToolSlugs: ['password-generator', 'zip-tools', 'css-animator'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'password-generator': {
    heading: 'Generating Unbiased Cryptographic Passwords and Checking Entropy Locally',
    overview: [
      'Weak or reused passwords remain one of the biggest personal security risks, yet generating passwords on remote websites exposes secrets over the network. LocalKit Password Generator uses window.crypto.getRandomValues() with unbiased rejection sampling (never Math.random()) and never logs, transmits, or persists generated passwords by default.',
      'Configure length, character classes, ambiguous-character exclusions, and secure Fisher-Yates shuffling guaranteeing at least one character from each chosen pool—paired with exact Shannon entropy readout (bits) and a transparent local heuristic strength meter.',
    ],
    steps: [
      'Choose Random Password or Passphrase mode and adjust the length slider to meet your account requirements.',
      'Toggle character classes (uppercase, lowercase, digits, symbols) and optionally exclude visually ambiguous characters (0/O, 1/l/I).',
      'Inspect the computed entropy in bits and local strength heuristic feedback.',
      'Copy the password directly to your clipboard (with mask/unmask toggle) and save it immediately inside your dedicated password manager.',
    ],
    exampleTitle: 'Example: Understanding 16-Character vs. 20-Character Random Entropy',
    exampleBody:
      'A 16-character password drawn uniformly from 94 printable ASCII characters provides 16 × log₂(94) ≈ 104.9 bits of entropy, while a 20-character password reaches ≈ 131.1 bits—making offline brute-force guessing computationally infeasible.',
    tips: [
      'The strength checker runs strictly locally using deterministic heuristics (length, variety, sequences, repetition)—it does not send your password to external breach APIs.',
      'Generated secrets are intentionally omitted from Local Vault backups and localStorage so passwords do not linger in browser storage.',
      'Use unique generated passwords for every financial, email, and hosting account.',
    ],
    relatedToolSlugs: ['qr-generator', 'text-toolbox', 'zip-tools'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
  'zip-tools': {
    heading: 'Creating and Safely Extracting ZIP Archives Directly in Browser Memory',
    overview: [
      'Bundling multiple project deliverables into one archive—or inspecting an incoming ZIP file before saving individual attachments—should not require installing third-party archivers or uploading files to cloud converters. LocalKit ZIP Tools uses fflate locally to build and inspect standard ZIP archives right in your browser.',
      'To protect your browser from malformed archives, extraction enforces strict safety guards: path-traversal sanitization (neutralizing ../ segments), caps on entry count (500), per-file uncompressed size (50 MB), and total uncompressed size (150 MB).',
    ],
    steps: [
      'In Create ZIP mode, drop files or click Add Files / Add Folder (on browsers supporting directory selection), name your archive, and choose compression level (0 Store, 6 Balanced, or 9 Maximum).',
      'Click Build & Download ZIP to package every queued file locally into a standard .zip download.',
      'In Extract ZIP mode, drop or select a .zip archive to inspect sanitized paths and uncompressed sizes in a clean table.',
      'Save individual files or check specific entries and click Download Selected to repack only what you need.',
    ],
    exampleTitle: 'Example: Pulling Two Invoices Out of a 30-File Client Archive',
    exampleBody:
      'Open the client ZIP in Extract mode, inspect all 30 sanitized file paths without cluttering your Downloads folder, save just the two needed PDFs—or select five related files and repack them into a clean smaller ZIP.',
    tips: [
      'Already-compressed formats like JPG, PNG, MP4, and PDF gain little from level 9 compression—use level 0 (Store) or 6 (Balanced) for faster bundling.',
      'Password-encrypted or corrupted ZIP archives display a clear inline error rather than failing silently.',
      'For shrinking images before zipping, run them through Image Compressor first.',
    ],
    relatedToolSlugs: ['image-compressor', 'pdf-merger', 'text-toolbox'],
    relatedGuideSlug: 'compress-images-and-pdfs-under-upload-limits',
  },
  'timetable-planner': {
    heading: 'Building Weekly Class Timetables and Rotating Shift Rosters With .ics Export',
    overview: [
      'Students juggling lectures, labs, and tutorials—and shift workers alternating Week A / Week B day, evening, and night shifts—need a fast schedule builder that catches overlaps immediately. LocalKit Timetable & Shift Roster Planner shares one clean grid engine across Class Timetable and Shift Roster modes, with local IndexedDB persistence.',
      'Automatic overlap detection flags conflicting time blocks (including overnight shifts spanning midnight), tallies daily and weekly hours, prints cleanly, and expands your schedule across 4, 8, or 12 weeks into standard .ics calendar events.',
    ],
    steps: [
      'Choose Class Timetable or Shift Roster mode (or load a built-in sample week) and enable Week A / Week B rotation if your schedule alternates.',
      'Add time blocks with title, day, start/end times, location/room, color tag, and notes.',
      'Watch automatic conflict badges and daily/weekly total hours update live as you edit blocks.',
      'Save your timetable locally, print a clean weekly sheet, or choose a start date and week window to export .ics calendar events.',
    ],
    exampleTitle: 'Example: Exporting a 12-Week Semester Class Schedule to Phone Calendar',
    exampleBody:
      'Enter your 6 recurring lectures and labs with room numbers, verify zero overlap conflicts, set the semester Monday start date and 12-week window, and export one .ics file containing individual VEVENT entries ready for Apple, Google, or Outlook Calendar.',
    tips: [
      'Because .ics export expands occurrences into explicit VEVENT blocks across your chosen date window, it imports reliably across every calendar app without RRULE quirks.',
      'Overnight shift blocks (for example, 22:00 to 06:00) are handled cleanly during conflict detection and hour tallying.',
      'Combine your weekly timetable with the Assignment Deadline Board to spot heavy exam weeks early.',
    ],
    relatedToolSlugs: ['deadlines', 'countdown-reminders', 'gpa-calculator'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'habit-tracker': {
    heading: 'Tracking Daily and Weekly Routines With Schedule-Aware Streaks and Heatmaps',
    overview: [
      'Many habit trackers unfairly reset your streak to zero on weekends even when a habit is only scheduled for weekdays, or hide your routine data inside proprietary mobile accounts. LocalKit Habit Tracker stores every habit and check-in locally in IndexedDB with schedule-aware streaks (Daily, Specific Weekdays, or X Times per Week) and explicit Streak Freeze days.',
      'Visualize consistency with a pure CSS/SVG 7-day and 30-day activity heatmap, edit past days cleanly, archive finished habits without losing history, and export CSV logs, .ics weekly reminders, or Pro PNG summary cards.',
    ],
    steps: [
      'Add a habit with name, schedule type (Daily, Specific Weekdays, or X Times/Week), daily target count, and color tag—or load sample habits.',
      'Check off today’s progress or select a recent date in the calendar strip to backfill missed logs accurately.',
      'Mark planned travel or rest days with a Streak Freeze so intentional breaks are documented transparently instead of erasing momentum.',
      'Inspect current and longest streaks on the 30-day heatmap, archive completed routines, or export CSV and .ics reminders.',
    ],
    exampleTitle: 'Example: Maintaining a 4×/Week Workout Habit Without Weekend Guilt',
    exampleBody:
      'Create "Strength & Mobility" set to 4 times per week. Whether you train Mon/Tue/Thu/Sat or Mon/Wed/Fri/Sun, hitting four check-ins within the week preserves your consecutive streak accurately.',
    tips: [
      'All dates use local calendar YYYY-MM-DD keys so late-night check-ins never drift to tomorrow in UTC.',
      'Start with 2–3 high-impact anchor habits rather than 10 simultaneous goals.',
      'Back up long streak histories periodically via the homepage Local Vault JSON export.',
    ],
    relatedToolSlugs: ['pomodoro-timer', 'countdown-reminders', 'timetable-planner'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'pomodoro-timer': {
    heading: 'Running Accurate, Drift-Free Focus Sessions in Your Browser',
    overview: [
      'Browser tabs throttle background JavaScript intervals, causing naive setInterval countdown timers to drift several minutes behind real clock time when you switch to your code editor or notes app. LocalKit Standalone Focus Timer computes remaining time against an absolute target timestamp and re-syncs immediately on visibilitychange so every session stays accurate.',
      'Customize focus, short break, and long break durations, track completed sessions and total focus minutes locally, play a clean procedural Web Audio chime on completion, and optionally enable Screen Wake Lock or browser notifications where supported.',
    ],
    steps: [
      'Type a short session label (what you are finishing right now) and set your Focus, Short Break, Long Break, and Cycles settings.',
      'Click Start to launch the countdown; watch the live page-title timer even while working in other tabs.',
      'When the Web Audio chime signals session end, step away during the break or enable Auto-Start for seamless cadence.',
      'Review today’s completed focus sessions and total focused minutes stored locally in your browser.',
    ],
    exampleTitle: 'Example: Running a Classic 4-Cycle Deep Work Block (2 Hours)',
    exampleBody:
      'Set 25m Focus / 5m Short Break / 15m Long Break every 4 cycles, label your session "Draft API Spec", mute notifications elsewhere, and complete four uninterrupted sprints with a single clear break rhythm.',
    tips: [
      'Browser notifications and Screen Wake Lock are feature-detected and strictly opt-in—if unsupported or declined, the timer and chime continue working smoothly.',
      'Audio chimes require prior user interaction (clicking Start) per browser autoplay policies.',
      'Need to attach Pomodoro counts directly to specific course assignments? Use the Assignment Deadline Board.',
    ],
    relatedToolSlugs: ['deadlines', 'habit-tracker', 'timesheet'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'countdown-reminders': {
    heading: 'Tracking Exams, Renewals, Trips, and Deadlines With .ics Calendar Exports',
    overview: [
      'Important recurring milestones—passport expirations, lease renewals, certification exams, visa deadlines, and annual insurance bills—are easy to forget until late fees or rush fees hit. LocalKit Countdowns & Event Reminders organizes every upcoming date locally in IndexedDB with live sorted countdowns, pinned featured events, and collapsed past history.',
      'Export single events or your entire upcoming schedule as standard .ics files with configurable alarm lead times, including automatic multi-year expansion for yearly recurring renewals.',
    ],
    steps: [
      'Add an event with title, category (Exam, Interview, Bill, Renewal, Trip, Other), date (all-day or exact local time), notes, and reminder alarm lead time.',
      'Toggle Yearly Recurring for annual renewals (such as passports, domains, or vehicle registration) and optionally pin your top priority event.',
      'Track live countdowns sorted chronologically while past events tuck neatly into a collapsible section.',
      'Export individual or bulk .ics calendar files, copy text summaries, or save a Pro PNG countdown card.',
    ],
    exampleTitle: 'Example: Tracking a Passport Renewal 6 Months Before Travel',
    exampleBody:
      'Add "Passport Renewal Deadline" as an All-Day Renewal event with a 7-day alarm lead time and Yearly Recurring enabled, then export to .ics so your phone calendar alerts you well before embassy wait times.',
    tips: [
      'All-day .ics exports use standard VALUE=DATE formatting so events appear cleanly at the top of your calendar without timezone shifts.',
      'Because LocalKit has no background server push service, export critical dates to your OS calendar (.ics) for guaranteed device alerts even when your browser is closed.',
      'Use Date & Age Calculator when you need exact working-day counts between two dates.',
    ],
    relatedToolSlugs: ['date-calculator', 'deadlines', 'receipt-warranty-vault'],
    relatedGuideSlug: 'spaced-repetition-sm2-study-guide',
  },
  'receipt-warranty-vault': {
    heading: 'Archiving Purchase Receipts and Tracking Warranty Expirations Locally',
    overview: [
      'Thermal store receipts fade to blank white paper within months—usually right before a laptop, appliance, or headphone warranty claim is needed. LocalKit Receipt & Warranty Vault compresses receipt photos locally in your browser before saving them into IndexedDB alongside merchant, purchase date, total, serial/model number, and warranty duration.',
      'Color-coded status badges (Active, Expiring Soon, Expired) track coverage automatically, .ics export puts warranty-expiry reminders on your calendar, ZIP export archives all receipt photos, and selected receipts can be handed straight into Expense Report Pack.',
    ],
    steps: [
      'Drop or capture a receipt photo (optionally run local browser OCR with language selection to pre-fill merchant, date, and total—always review before saving).',
      'Enter or confirm category, currency, warranty length in months (or exact expiry date), serial/model number, and notes.',
      'Filter your vault by category or search by merchant/model while checking Active, Expiring Soon, and Expired warranty badges.',
      'Export warranty-expiry .ics reminders, download a CSV log or full receipt-images ZIP, or send selected receipts to Expense Report Pack.',
    ],
    exampleTitle: 'Example: Saving a 24-Month Laptop Warranty With a 7-Day Expiry Alert',
    exampleBody:
      'Snap a photo of your electronics invoice, record the serial number and 24-month warranty window, export a 7-day-prior .ics calendar alert so you can inspect battery/hardware health before coverage ends, and back up the ZIP archive to a personal drive.',
    tips: [
      'Receipt images are automatically resized and compressed client-side before storing in IndexedDB to keep local browser storage quota lean.',
      'OCR is completely optional—if a crumpled thermal receipt scans poorly, type the fields directly in seconds.',
      'Because images live inside your local browser database, export periodic ZIP + Local Vault backups for high-value purchases.',
    ],
    relatedToolSlugs: ['expense-pack', 'countdown-reminders', 'zip-tools'],
    relatedGuideSlug: 'local-first-browser-privacy-and-passwords',
  },
};

export function getToolEditorialGuide(slug: string): ToolEditorialContent | undefined {
  return TOOL_EDITORIAL_GUIDES[slug];
}
