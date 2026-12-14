# LocalKit — Local-First Browser Utility Workbench

**LocalKit** is a privacy-first suite of five client-side file and design utilities built with **Astro**, **React 19**, **Tailwind CSS v4**, and **TypeScript** in a Swiss utilitarian workbench interface.

Every file transformation, PDF operation, image quantization, QR generation, and document export runs **100% locally in your browser** using Web Workers, `OffscreenCanvas`/Canvas, IndexedDB, and client-side libraries—zero user files are ever uploaded to a server.

---

## Core Principles

- **Zero-Upload Processing:** Images, PDFs, invoices, and resumes stay strictly in local browser memory.
- **Universal Dropzone & Cross-Tool Handoff:** Drop images or PDFs onto the home launchpad (`/`) to jump straight into the right tool, or send compressed images directly from Image Compressor to Invoice Generator as a company logo via IndexedDB (`localkit-transfer-db`).
- **Local Vault & Portability:** Inspect IndexedDB record counts and storage estimates, export/import full JSON backups, or wipe all local data (`localkit-db`, `localkit-clients-db`, `localkit-transfer-db`, and `localkit_*` storage keys while keeping your theme preference) from the home page.
- **Fast Navigation:** Press `1`–`5` on the home page to open a workspace, or press `⌘K` / `Ctrl+K` anywhere to open the Command Palette.
- **Optional Pro Licensing:** Free tier covers core workflows; optional Pro features unlock via a lightweight Cloudflare Pages Function (`/api/verify-license`) backed by Gumroad license verification.

---

## Workspaces

### 1. Image Compressor & Converter (`/tools/image-compressor`)
- **Web Worker Engine:** Compresses JPEG and WebP via `OffscreenCanvas` (with automatic main-thread `<canvas>` fallback) and quantizes PNG palettes via `upng-js`.
- **Target File Size (KB) Mode:** Binary-search quality loop (and UPNG color palette ladder for PNG) to fit beneath an exact KB budget (`50 KB`, `150 KB`, `500 KB`, or custom).
- **Resize Presets & Favicon Pack:** `Original`, `1920w Web`, `1200×630 OG`, `1080×1080 Square`, plus a one-click **Favicon Pack ZIP** (`16×16`, `32×32`, `180×180`, `512×512` PNGs + `site.webmanifest`) packaged with `fflate`.
- **Visual Inspection & Metadata:** Interactive Before/After split loupe (`100%` / `200%` zoom), local EXIF/header inspection with automatic metadata stripping on export, `Ctrl+V` clipboard paste, procedural 1600×1066 sample generator, bulk rename patterns (`{name}`, `{n}`, `{nn}`), batch savings readout, and **Send to Invoice Logo** handoff.

### 2. PDF Merger, Splitter & Organizer (`/tools/pdf-merger`)
- **Visual Page Workbench:** Lazy `pdfjs-dist` page thumbnails rendered at `0.25` scale via `IntersectionObserver`, drag-and-drop card reordering, and an offline 3-page sample PDF generator.
- **Images-to-PDF Mixing:** Drop `.jpg`/`.jpeg`/`.png` files alongside `.pdf` documents to embed images as centered A4 pages (`595.28 × 841.89 pt`).
- **Multi-Select & History Stack:** Checkbox and `Shift+Click` range selection with a floating bulk bar (Bulk Rotate `+90°`, Extract Selected to PDF, Bulk Delete) plus `⌘Z` / `⌘⇧Z` (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`) undo/redo history.
- **Export & Controls:** Merge, split-to-ZIP via `fflate`, export pages as `2x` DPI PNG ZIPs, stamp diagonal-center or tiled-grid watermarks (custom opacity & font size), add Pro page numbers (`1 / N` or `Page 1`), and edit PDF metadata (`Title`, `Author`, `Subject`).

### 3. Invoice Generator (`/tools/invoice-generator`)
- **Split-Pane Paper Studio:** Live zoomable (`Fit` / `75%` / `100%`) `A4` / `US Letter` preview across three templates (`Minimal`, `Executive`, `Compact`).
- **Vector PDF Export:** Lazy-loaded `@react-pdf/renderer` vector PDF output matching the live preview, plus browser print support.
- **Billing & Workflow Tools:** Architectural status stamps (`NONE`, `DRAFT`, `UNPAID`, `PAID`, `OVERDUE`), deposit / amount paid calculation into `Balance Due`, **Duplicate & Auto-Increment** (`INV-001` → `INV-002` with shifted due date), and local **Payment QR Code** generation via `qrcode`.
- **Zero-Server Persistence & Sharing:** Searchable IndexedDB Client Directory (`localkit-clients-db`), saved invoices (`localkit-db`), Pro canvas signature pad, auto-received logos from Image Compressor, and `#inv=` shareable links compressed client-side with `fflate`.

### 4. ATS Resume Workbench (`/tools/ats-resume`)
- **Live Paper Stage & Controls:** Toggle between **Formatted View** and **ATS Robot X-Ray View**, switch `A4` / `US Letter`, select ATS-safe fonts, adjust spacing (`Compact` / `Balanced` / `Airy`), and monitor a live dashed **Page 1 Cutoff Indicator**.
- **ATS Robot X-Ray & Local Bullet Linter:** Inspect the exact linear plain text parsed by ATS systems alongside real-time inline bullet checks flagging missing metrics, weak opening verbs, and bullets over `220` characters.
- **Structured Cards & JD Match Score:** Add, remove, and reorder `Summary`, `Experience`, `Projects`, `Education`, and `Skills` sections; score your resume against a pasted job description with clickable missing-keyword badges that append directly to Skills.
- **Export & Backup:** Print-ready PDF, Pro single-column `.docx` export via `docx`, JSON Resume export/import, and local version storage in IndexedDB.

### 5. CSS & Tailwind Animation Studio (`/tools/css-animator`)
- **Interactive Timeline Rail:** Click anywhere along `0%–100%` to insert interpolated stops, drag/delete intermediate keyframes, scrub or play/pause (`Space`), and switch playback speed (`0.25x`, `0.5x`, `1x`, `2x`).
- **Preview Targets & Triggers:** Test animations against `Button`, `Modal Card`, `Toast`, `Badge`, and `Skeleton` UI components with `Mount`, `Hover`, and `Click` triggers.
- **Curve & Transform Controls:** Per-stop `translateX`, `translateY`, `scale`, `rotate`, `skewX`, `rotateY`, `blur`, and `opacity`, interactive SVG `cubic-bezier(x1, y1, x2, y2)` handle editor, and 14 built-in UI micro-interaction presets.
- **4-Way Code Export:** Export **Raw CSS**, **Tailwind v3**, **Tailwind v4 `@theme`**, or **Framer Motion** (`motion.div`), with an optional `prefers-reduced-motion` safety wrapper toggle.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Framework & UI** | Astro (`output: 'static'`), React 19, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React |
| **Language** | TypeScript (strict mode) |
| **Client-Side Engines** | `upng-js`, `pdf-lib`, `pdfjs-dist`, `fflate`, `@react-pdf/renderer`, `docx`, `qrcode`, `idb` |
| **Edge / Licensing** | Cloudflare Pages Functions (`/functions/api/verify-license.ts`), Wrangler |

---

## Project Structure

```text
.
├── functions/
│   └── api/
│       └── verify-license.ts      # Gumroad license verification endpoint (Cloudflare Pages Function)
├── public/
│   └── manifest.webmanifest       # PWA manifest
├── src/
│   ├── components/
│   │   ├── layout/                # CommandPalette & ProModal
│   │   └── ui/                    # Shared Swiss workbench controls (StudioControls.tsx)
│   ├── layouts/
│   │   └── BaseLayout.astro       # Shared header, privacy bar, theme script, and fonts
│   ├── lib/
│   │   ├── license.ts             # Pro license state & modal events
│   │   ├── storage.ts             # IndexedDB persistence, backup export/import, storage telemetry
│   │   └── transfer.ts            # Cross-tool IndexedDB file transfer
│   ├── pages/
│   │   ├── index.astro            # Launchpad, universal dropzone, and Local Vault
│   │   └── tools/                 # Astro routes for each of the 5 utilities
│   ├── styles/
│   │   └── global.css             # Tailwind v4 theme, .workbench-canvas, .studio-range, print rules
│   └── tools/
│       ├── image-compressor/
│       ├── pdf-merger/
│       ├── invoice-generator/
│       ├── ats-resume/
│       └── css-animator/
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── wrangler.toml
```