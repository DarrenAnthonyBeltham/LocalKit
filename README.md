# LocalKit — Local-First Privacy Utility Workbench

**LocalKit** is a privacy-first suite of **35 client-side utilities** across Documents, Work, Study, Dev, and Daily—built with **Astro**, **React 19**, **Tailwind CSS v4**, and **TypeScript** in a Swiss utilitarian workbench interface.

Every file transformation, PDF operation, image compression, OCR scan, calculation, archive action, and document export runs **100% locally in your browser** using Web Workers, WebAssembly/WebGPU, Canvas / `OffscreenCanvas`, IndexedDB, Web Crypto, and client-side libraries—zero user files are uploaded to a server.

---

## Core Architecture & Platform Highlights

- **Zero-Upload Processing:** Images, PDFs, receipts, budgets, contracts, leases, passwords, schedules, and study decks stay strictly in local browser memory.
- **Local OCR Engine (`src/lib/ocr-engine.ts`):** PaddleOCR PP-OCR runs locally through ONNX Runtime Web in a dedicated Web Worker with WebGPU/WASM execution and automatic Tesseract.js fallback. Script packs cover Latin/European, Indonesian, Vietnamese, Turkish, Polish, CJK, Korean, Thai, Cyrillic, and Arabic receipts and documents; downloaded models are cached on-device for offline reuse. OCR passes include color-first extraction, enhanced rescue passes, deskew/crop preprocessing, and text-box output for PDF form fields.
- **Categorized Navigation & Registry:** Central registry (`src/lib/tools-registry.ts`) powers grouped header dropdowns (`Documents`, `Work`, `Study`, `Dev`, `Daily`), category filter tabs on `/`, and the `⌘K` / `Ctrl+K` Command Palette.
- **Cross-Tool IndexedDB Transfer Bus (`src/lib/transfer.ts`):**
  - Homepage Universal Dropzone → Image Compressor or PDF Organizer
  - Image Compressor → Invoice Generator logo
  - Timesheet → Invoice Generator line items
  - ATS Resume → Cover Letter Builder
  - Receipt & Warranty Vault → Expense Report Pack
  - Expense Report Pack → Budget Tracker transactions
  - PDF Study Notes Extractor → Spaced Repetition Flashcards deck
  - Job Tracker offer → Contract & NDA Checklist review context
- **Local Vault Backup & Restore (`src/lib/backup.ts` + `src/lib/storage.ts`):** Versioned v2 JSON backups (with legacy v1 import support) covering `localkit-db` records, `localkit-clients-db` clients, and allowlisted portable `localStorage` drafts; Merge or Replace import modes; optional Pro **AES-GCM-256 / PBKDF2** passphrase-encrypted backups; live `navigator.storage.estimate()` telemetry; and Wipe All Local Data. (License keys, ad-pass tokens, and theme preferences are excluded from portable backups.)
- **PWA & Offline Cache:** `public/manifest.webmanifest` and `src/lib/launch-queue.ts` support OS `file_handlers` for installed PWAs. `public/sw.js` precaches core routes/assets, runtime-caches same-origin navigation and static assets, and preserves the persistent `localkit-ocr-models-v1` cache across service worker upgrades so OCR language packs stay available offline. Service workers are unregistered on localhost during development.
- **Optional Pro Licensing:** Free tier covers core workflows; optional Pro verification calls `POST /api/verify-license` backed by Gumroad (`api/verify-license.ts` and `functions/api/verify-license.ts`).

---

## Workspaces (35 Tools)

### Documents (3)
1. **Image Compressor & Converter (`/tools/image-compressor`)** — Web Worker JPEG/WebP compression, UPNG quantization, target-KB binary search, split loupe, EXIF inspection/strip, Favicon ZIP, ID/passport presets, social/banner crop presets (`LinkedIn Banner`, `YouTube Thumbnail`, `Story`, `X Header`), 4×6 print sheet, and honest HEIC decode fallback notice.
2. **PDF Merger, Splitter & Organizer (`/tools/pdf-merger`)** — Organize & Merge (PDF + JPG/PNG/WebP/AVIF to A4, drag reorder, undo/redo, watermarks, page numbers, metadata, split ZIP, 2× PNG ZIP), Compress to Size, Sign & Fill, and Scan Cleanup with local PaddleOCR text extraction.
3. **PDF Application Form Filler (`/tools/pdf-form-filler`)** — AcroForm + visual flat field detection with local PaddleOCR text boxes, checkboxes, photo frames, signature placement/cleanup, profile autofill, JSON import/export, and flattened PDF export.

### Work (10)
4. **Invoice Generator (`/tools/invoice-generator`)** — 3 live print templates, `@react-pdf/renderer` export, client directory, payment QR, `#inv=` share links, Timesheet handoff receiver, `.ics` due date, and local PaddleOCR scan that auto-fills invoice number, issue/due dates, line items, tax, and totals.
5. **ATS Resume Formatter (`/tools/ats-resume`)** — Formatted & X-Ray views, bullet linter, JD match scorer, PDF/DOCX/JSON Resume export, Cover Letter handoff.
6. **Timesheet → Invoice (`/tools/timesheet`)** — Live stopwatch, manual logs, hourly rate, weekly rollup, Send to Invoice handoff.
7. **Expense Report Pack (`/tools/expense-pack`)** — Receipt images + local PaddleOCR receipt parsing, category totals, cover + receipts PDF, CSV export, receives Receipt Vault handoffs, sends to Budget Tracker.
8. **Split Bills & Group Ledger (`/tools/split-bills`)** — Local PaddleOCR receipt splitter with multilingual currency/date parsing + multi-expense Group Ledger (equal/exact/percentage/shares, largest-remainder minor-unit math, settle-up transfers, CSV, free PNG summary card).
9. **Cover Letter Builder (`/tools/cover-letter`)** — Resume handoff + JD keyword matcher, 3 tone presets, print PDF & `.docx`.
10. **Job Application Tracker (`/tools/job-tracker`)** — Table & Kanban views, follow-up badges, CSV & `.ics` exports, Review Offer Contract handoff.
11. **Take-Home Pay Calculator (`/tools/pay-calculator`)** — Gross-to-net across 29 currencies, Part-Time Student / Salaried / Hourly / Regional presets, Offer A vs B compare, CSV & Pro PNG summary card.
12. **vCard & QR Contact Card (`/tools/vcard-qr`)** — Digital business card, live vCard 3.0 QR, `.vcf`, PNG/SVG, WCAG contrast check, optional center logo & print sheet.
13. **Contract, NDA & Lease Redline Checklist (`/tools/contract-checklist`)** — Local PDF/text scanner with PaddleOCR fallback for scanned PDFs, switchable rulesets (**Contract & NDA: 8 rules** and **Lease & Tenancy: 10 rules**), custom rules, Markdown & print export, receives offer context from Job Tracker. (Automated keyword checklist — not legal advice.)

### Study (5)
14. **Spaced Repetition Flashcards (`/tools/flashcards`)** — SM-2 study studio, bulk `Front | Back` editor, Anki TSV/CSV import & export, receives PDF Notes handoffs.
15. **Citation & Bibliography Formatter (`/tools/citations`)** — `APA 7th`, `MLA 9th`, `Harvard`, `Chicago`, BibTeX & `.docx` export.
16. **Grade & GPA Solver (`/tools/gpa-calculator`)** — Weighted course grade, final exam solver, multi-scale cumulative GPA & target solver (`4.0`, `4.3`, `5.0`, `7.0 AU`, `10.0`, `de-5`, `100%`), CSV & Pro PNG summary card.
17. **Assignment Deadline Board (`/tools/deadlines`)** — Course-tagged tasks, countdown badges, Web Audio Pomodoro timer, `.ics` export.
18. **PDF → Study Notes Extractor (`/tools/pdf-notes`)** — TF-ISF scoring with `[p. X]` citations, density presets, editable outline, PaddleOCR fallback for scanned pages, Markdown / print / `.docx`, Send to Flashcards handoff.

### Dev (1)
19. **CSS & Tailwind Animation Studio (`/tools/css-animator`)** — Timeline rail, `cubic-bezier` editor, 14 presets, Raw CSS / Tailwind v3 / Tailwind v4 / Framer Motion export.

### Daily (16)
20. **Monthly Budget & Expense Tracker (`/tools/budget-tracker`)** — Limits, pure SVG charts, CSV import w/ mapping & dedupe, rollover, recurring templates, `.ics` reminders, Pro PNG summary card, receives Expense Pack handoffs.
21. **Rent & Utilities Splitter (`/tools/rent-splitter`)** — Equal/area/income/exact splits, move-in/out proration, per-utility rules, settle-up, CSV, `.ics`, Pro PNG card.
22. **Loan, EMI & Installment Calculator (`/tools/loan-calculator`)** — Reducing-balance & flat-rate math, extra payments, 3-offer compare, amortization table, CSV, `.ics` schedule, Pro PNG card.
23. **QR Code Generator & Scanner (`/tools/qr-generator`)** — URL/Text/Wi-Fi (password never saved in presets)/Email/SMS/Phone/Geo, contrast check, PNG/SVG, feature-detected `BarcodeDetector` scanner.
24. **Unit Converter (`/tools/unit-converter`)** — 13 categories (incl. cooking US vs metric cup, SI vs IEC data, affine temperature), multi-unit board, comma decimals, pinned favorites.
25. **Offline Currency Converter (`/tools/currency-converter`)** — 29 currencies using **manually entered local rates only** (no live rate APIs).
26. **Percent, Discount, Tip & Markup (`/tools/percent-calculator`)** — Stacked & reverse discounts, tip split rounding, user-entered tax add/remove, markup vs margin, Pro PNG card.
27. **Date & Age Calculator (`/tools/date-calculator`)** — Exact age, date difference, business days w/ custom local holidays, leap-year-safe add/subtract, countdown + `.ics`.
28. **Text Toolbox & Diff Checker (`/tools/text-toolbox`)** — Grapheme/word stats, case converters, sort/dedupe/trim/find-replace, LCS line diff (400-line cap), safe React JSX Markdown preview (no raw HTML), `.txt`/`.md` export.
29. **Password Generator & Strength (`/tools/password-generator`)** — `crypto.getRandomValues` rejection sampling, zero `Math.random()`, entropy bits, local heuristic strength check (not `zxcvbn`/HIBP), zero persistence.
30. **ZIP Creator & Extractor (`/tools/zip-tools`)** — `fflate` archive creation (files/folders, levels `0`/`6`/`9`) & safe extraction (path sanitization, 500 entries / 50 MB file / 150 MB total caps).
31. **Timetable & Shift Roster Planner (`/tools/timetable-planner`)** — Class & shift modes, A/B rotations, overnight conflict detection, hour totals, print view, expanded `.ics` export.
32. **Habit Tracker & Routine Board (`/tools/habit-tracker`)** — Daily/weekday/X-per-week schedules, streak freezes, 30-day heatmap, notes, CSV, 4-week `.ics`, Pro PNG card.
33. **Standalone Focus Timer (`/tools/pomodoro-timer`)** — Timestamp-synced drift-proof timer, Web Audio chime, optional Wake Lock & permission-gated notifications, session log.
34. **Countdowns & Event Reminders (`/tools/countdown-reminders`)** — Upcoming/past lists, pinned featured countdown, yearly recurrence expansion (5 individual `VEVENT`s), `.ics` alarms, Pro PNG card.
35. **Receipt & Warranty Vault (`/tools/receipt-warranty-vault`)** — Compressed local receipt photos, optional PaddleOCR auto-fill (merchant, date, total, currency, items), warranty status badges, 7-day `.ics` alerts, CSV & Pro ZIP pack, Send to Expense Pack handoff.

---

## Project Structure

```text
.
├── api/                         # Vercel serverless license verification
├── functions/api/               # Cloudflare Pages license verification
├── public/                      # favicon.svg, manifest.webmanifest, sw.js
├── src/
│   ├── components/              # layout/ (CommandPalette, ProModal), ui/ (StudioControls, OcrLanguageSelect)
│   ├── layouts/BaseLayout.astro # Categorized 48px workbench header & theme script
│   ├── lib/                     # backup, currencies, ics, launch-queue, license, ocr-engine, paddle-models, paddle-ocr.worker, paddle-postprocess, storage, summaryCard, target-compress, tools-registry, transfer
│   ├── pages/                   # index.astro + tools/ (35 static tool pages) + static legal/info pages
│   ├── styles/global.css        # Tailwind v4 tokens, .workbench-canvas, .studio-range, print rules
│   └── tools/                   # Client-side React workbench islands (35 tool folders)
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── wrangler.toml
```

---

## Verification

```bash
npx tsc --noEmit
npx astro check
npm run build
```

The production static build must compile cleanly with zero TypeScript errors. PaddleOCR model and ONNX Runtime WASM base URLs can be overridden with `PUBLIC_OCR_MODEL_BASE_URL` and `PUBLIC_ORT_WASM_BASE_URL` (see `.env.example`).
