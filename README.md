# LocalKit — Local-First Privacy Utility Workbench

**LocalKit** is a privacy-first suite of **19 client-side utilities** across Documents, Work, Study, and Dev—built with **Astro**, **React 19**, **Tailwind CSS v4**, and **TypeScript** in a Swiss utilitarian workbench interface.

Every file transformation, PDF operation, form detection, image compression, calculation, and document export runs **100% locally in your browser** using Web Workers, Canvas / `OffscreenCanvas`, IndexedDB, and client-side engines—zero user files are ever uploaded to a server.

---

## Core Architecture & Features

- **Zero-Upload Processing:** Images, PDFs, forms, receipts, invoices, resumes, contracts, and study decks stay strictly in local browser memory.
- **Categorized Navigation & Registry:** Central tool registry (`src/lib/tools-registry.ts`) powers grouped header dropdowns (`Documents`, `Work`, `Study`, `Dev`), category filter tabs on `/`, and a grouped `⌘K` / `Ctrl+K` Command Palette.
- **Universal Dropzone, Launch Queue & Cross-Tool Handoff:**
  - Drop images or PDFs onto `/` to launch straight into the matching tool via `localkit-transfer-db`.
  - PWA OS `file_handlers` (`public/manifest.webmanifest` + `src/lib/launch-queue.ts`) let installed desktop/PWA users open `.pdf` or image files directly into the active workspace.
  - Typed cross-tool transfers support Image Compressor → Invoice Logo, Timesheet → Invoice line items, and ATS Resume → Cover Letter.
- **Local Vault & Portability:** Inspect live `navigator.storage.estimate()` usage and IndexedDB record counts (`localkit-db`), export/import full JSON backups, or wipe all local data (`localkit-db`, `localkit-clients-db`, `localkit-transfer-db`, and `localkit_*` storage keys while preserving theme preference).
- **Optional Pro Licensing (Cloudflare Pages & Vercel):** Free tier covers core workflows; optional Pro license verification calls `POST /api/verify-license` backed by Gumroad, with shared server logic supporting both **Vercel Functions** (`api/verify-license.ts`) and **Cloudflare Pages Functions** (`functions/api/verify-license.ts`).

---

## Workspaces (19 Tools)

### Documents

1. **Image Compressor & Converter (`/tools/image-compressor`)**
   - Web Worker JPEG/WebP compression + UPNG PNG quantization, target file-size binary search (`50 KB`, `150 KB`, `500 KB`, custom), Before/After split loupe, EXIF inspection/stripping, Favicon Pack ZIP export, and **Send to Invoice Logo** handoff.
   - **ID / Passport Photo Mode:** Interactive crop/zoom frame with face-alignment guide, official size presets (`2x2 in US`, `35x45 mm EU`, `3x4 cm`, `4x6 cm`, `LinkedIn Square`), background fill colors, and a **4x6 Print Sheet Generator**.
2. **PDF Merger, Splitter & Organizer (`/tools/pdf-merger`)**
   - **Organize & Merge:** Lazy `pdfjs-dist` thumbnails, drag-and-drop reordering, images-to-PDF mixing, multi-select bulk actions, `⌘Z`/`⌘⇧Z` undo/redo, watermarks, page numbers, metadata editor, split ZIP, and `2x` PNG ZIP export.
   - **Compress to Size:** Target presets (`< 1 MB`, `< 2 MB`, `< 5 MB`, custom KB) using binary-search compression (`src/lib/target-compress.ts`).
   - **Sign & Fill:** Interactive signature pad + click-to-place signatures, text, checkmarks, and date stamps flattened with `pdf-lib`.
   - **Scan Cleanup:** Rotation/deskew, contrast/brightness, and grayscale/B&W threshold filters pushed directly into the PDF stack.
3. **PDF Application Form Filler (`/tools/pdf-form-filler`)**
   - Auto-detects AcroForm widgets (text, multiline, checkboxes, radio groups, dropdowns) as well as flat checkboxes, table cells, horizontal row bands, fill lines, enclosed photo boxes, and signature lines.
   - Click boxes to toggle, upload photos into photo frames or anywhere on the page, draw or upload signature images (with white-paper background cleanup), auto-fill profile fields, export/import form JSON values, and export a flattened PDF.

### Work

4. **Invoice Generator (`/tools/invoice-generator`)**
   - Split-pane live `A4` / `US Letter` studio across `Minimal`, `Executive`, and `Compact` templates, vector PDF via `@react-pdf/renderer`, IndexedDB client directory, Payment QR (`qrcode`), `#inv=` share links, Timesheet handoff receiver, and `.ics` due-date calendar export.
5. **ATS Resume Formatter (`/tools/ats-resume`)**
   - Formatted View vs. ATS Robot X-Ray View, live Page 1 cutoff line, inline bullet linter, job-description match scorer, PDF/DOCX/JSON Resume exports, and 1-click **Generate Cover Letter** handoff.
6. **Timesheet → Invoice (`/tools/timesheet`)**
   - Live clock-in/out stopwatch, manual time logs, hourly rate and client/project tags, weekly rollup summary, IndexedDB persistence, and 1-click **Send to Invoice** handoff.
7. **Expense Report Pack (`/tools/expense-pack`)**
   - Drop receipt images, enter date/merchant/category/amount, view category totals, and export a combined Receipt PDF with a cover summary page + CSV totals sheet.
8. **Split Bills & Receipt Scanner (`/tools/split-bills`)**
   - Scan receipt photos locally using Canvas contrast preprocessing + `tesseract.js` WASM OCR, assign items equally or per person, prorate tax/service/tip fairly, copy chat summaries, export PNG settlement cards, and save splits in IndexedDB.
9. **Cover Letter Builder (`/tools/cover-letter`)**
   - Accepts ATS Resume handoffs or saved resumes, matches job description keywords, provides a 3-paragraph tone switcher (`Direct`, `Formal`, `Startup`), and exports print PDF or `.docx`.
9. **Job Application Tracker (`/tools/job-tracker`)**
   - Switchable Table View and Kanban Pipeline (`Wishlist`, `Applied`, `Screening`, `Interview`, `Offer`, `Rejected`), automatic `Overdue` / `Due Soon` badges, CSV export, and `.ics` follow-up/interview export.
10. **Take-Home Pay Calculator (`/tools/pay-calculator`)**
    - Gross-to-net calculator across currencies (`USD`, `IDR`, `EUR`, `GBP`, `SGD`) with overtime, pre/post-tax deductions, rate conversion table, side-by-side Offer A vs. Offer B comparison, and CSV export.
11. **vCard & QR Contact Card (`/tools/vcard-qr`)**
    - Monochrome digital business card preview with live vCard 3.0 QR code, `.vcf` download, PNG/SVG QR export, WCAG contrast check, optional center logo, and printable multi-card sheet.
12. **Contract & NDA Checklist (`/tools/contract-checklist`)**
    - Local rule scanner over pasted contract text or extracted PDF text flagging 8 risk categories (`IP Assignment`, `Non-Compete`, `Unlimited Liability`, `Auto-Renewal`, `Extended Payment Terms`, `Termination`, `Confidentiality`, `Jurisdiction/Arbitration`), click-to-scroll clause highlights, custom keyword rules, and Markdown/print redline export.

### Study

13. **Spaced Repetition Flashcards (`/tools/flashcards`)**
    - Offline **SM-2 algorithm** study studio (`Space` to reveal, `1`–`4` recall ratings with live interval previews), bulk `Front | Back` deck editor, and Anki TSV/CSV import & export.
14. **Citation & Bibliography Formatter (`/tools/citations`)**
    - Multi-author citation builder supporting `APA 7th`, `MLA 9th`, `Harvard`, and `Chicago` (bibliography + in-text citations), BibTeX export, and hanging-indent `.docx` export.
15. **Grade & GPA Solver (`/tools/gpa-calculator`)**
    - Weighted Course Grade calculator, Final Exam Score Solver ("What Do I Need?"), multi-scale cumulative GPA planner (`4.0`, `4.3`, `5.0`, `100%`), and Target GPA reverse solver.
16. **Assignment Deadline Board (`/tools/deadlines`)**
    - Course-tagged task tracker with live countdown badges, task-attached Web Audio Pomodoro timer (`25/5`), and `.ics` calendar export.
17. **PDF → Study Notes Extractor (`/tools/pdf-notes`)**
    - Extractive TF-ISF scoring over local PDFs with `[p. X]` citations, density presets (`15%`, `30%`, `50%`), editable 1-page outline, and Markdown / print / `.docx` export.

### Dev

18. **CSS & Tailwind Animation Studio (`/tools/css-animator`)**
    - Interactive timeline rail, `cubic-bezier` curve editor, 14 UI micro-interaction presets, and 4-way code export (**Raw CSS**, **Tailwind v3**, **Tailwind v4 `@theme`**, **Framer Motion**).

---

## Project Structure

```text
.
├── api/
│   ├── _verify-license.ts         # Shared Gumroad license verification handler
│   └── verify-license.ts          # Vercel Serverless Function (POST /api/verify-license)
├── functions/
│   └── api/
│       └── verify-license.ts      # Cloudflare Pages Function (POST /api/verify-license)
├── public/
│   ├── favicon.svg                # Monochrome LocalKit icon
│   └── manifest.webmanifest       # PWA manifest + OS file_handlers
├── src/
│   ├── components/
│   │   ├── layout/                # CommandPalette & ProModal
│   │   └── ui/                    # Shared Swiss workbench controls (StudioControls.tsx)
│   ├── layouts/
│   │   └── BaseLayout.astro       # Categorized 48px workbench header, theme script, fonts
│   ├── lib/
│   │   ├── ics.ts                 # RFC 5545 .ics calendar generator
│   │   ├── launch-queue.ts        # PWA window.launchQueue OS file consumer
│   │   ├── license.ts             # Pro license state & modal events
│   │   ├── storage.ts             # IndexedDB persistence, JSON backup, storage telemetry
│   │   ├── target-compress.ts     # Binary-search target byte-size compressor helper
│   │   ├── tools-registry.ts      # Central metadata & categories for all 18 tools
│   │   └── transfer.ts            # Cross-tool IndexedDB asset transfer bus
│   ├── pages/
│   │   ├── index.astro            # Launchpad, universal dropzone, filter tabs & Local Vault
│   │   └── tools/                 # Static Astro routes for all 19 utilities
│   ├── styles/
│   │   └── global.css             # Tailwind v4 theme, .workbench-canvas, .studio-range, print rules
│   └── tools/                     # Client-side React workbench islands per tool
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── wrangler.toml
```
