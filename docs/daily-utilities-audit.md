# LocalKit Ground-Truth Audit — Daily Utilities & Platform Features

Snapshot date: 2026-12-21
Purpose: this file is the **factual baseline** for the implementation prompt in `docs/prompts/daily-utilities-master-prompt.md`. It exists so an AI coding agent does not guess, duplicate, or hallucinate existing features.

> **Code is the source of truth.** This audit was verified by reading the repository at the date above. Before changing anything, re-verify every symbol, path, and claim below with `read` / `grep`. If the code disagrees with this file, **the code wins** — report the drift and continue from reality.

---

## 1. Verified stack and scripts (`package.json`)

| Item | Verified value |
|---|---|
| Framework | `astro` `^7.5.1` (`AGENTS.md` still says "Astro 5" — docs drift; trust `package.json`) |
| UI | `react` `^19.3.1`, `react-dom` `^19.3.1`, `@astrojs/react` |
| Styling | `tailwindcss` `^4.3.5`, `@tailwindcss/vite` |
| TypeScript | `typescript` `^6.0.3` |
| Scripts | `dev`, `build`, `preview`, `astro` (no test runner, no linter configured) |
| Dependencies present | `@react-pdf/renderer`, `docx`, `fflate`, `idb`, `lucide-react`, `pdf-lib`, `pdfjs-dist`, `qrcode`, `tesseract.js`, `upng-js` |
| Dependencies **absent** | no HEIC decoder (`heic2any` etc.), no QR *decoder* (`jsqr`, `@zxing/*`), no Markdown parser (`marked`, `markdown-it`), no chart library, no `zxcvbn`, no i18n library, no diff library |

Runtime constraint: **100% client-side processing**. `functions/api/verify-license.ts` is the only Cloudflare Pages function and only verifies license keys; do not add user-file upload endpoints.

---

## 2. Architecture map (verified paths)

| Area | Files |
|---|---|
| Layout / theme / nav | `src/layouts/BaseLayout.astro` (reads registry, nav popovers, mobile menu) |
| Launchpad + Local Vault | `src/pages/index.astro` (registry cards, universal drop, JSON backup/import/wipe) |
| Tool routes | `src/pages/tools/<slug>.astro` (19 files) |
| Tool islands | `src/tools/<slug>/` (React 19 components) |
| Shared libs | `src/lib/storage.ts`, `license.ts`, `monetization.ts`, `currencies.ts`, `ics.ts`, `transfer.ts`, `launch-queue.ts`, `target-compress.ts`, `ocr-engine.ts`, `tools-registry.ts` |
| Shared UI | `src/components/ui/StudioControls.tsx`, `OcrLanguageSelect.tsx` |
| Layout components | `src/components/layout/CommandPalette.tsx`, `ProModal.tsx`, `AdSlot.tsx` |
| PWA | `public/manifest.webmanifest` (exists), `public/favicon.svg`, `public/robots.txt` |
| Agent rules | `AGENTS.md`, `.agents/skills/build-utility-tool/SKILL.md`, `.agents/skills/verify-and-ship/SKILL.md` |

---

## 3. Tool registry facts (`src/lib/tools-registry.ts`)

- `ToolCategory = 'documents' | 'work' | 'study' | 'dev'` — **there is no `daily` category yet**.
- `TOOL_CATEGORIES` exports those 4 categories with labels/descriptions.
- `TOOLS_REGISTRY` contains **19 tools**:
  `image-compressor`, `pdf-merger`, `pdf-form-filler`, `invoice-generator`, `ats-resume`, `timesheet`, `expense-pack`, `split-bills`, `cover-letter`, `job-tracker`, `pay-calculator`, `vcard-qr`, `contract-checklist`, `flashcards`, `citations`, `gpa-calculator`, `deadlines`, `pdf-notes`, `css-animator`.
- `ToolDefinition` fields: `slug`, `name`, `shortName`, `category`, `description`, `href`, `keywords`, `acceptsMimeTypes`, `tags`, optional `shortcut`.
- Shortcuts already taken: `1` image-compressor, `2` pdf-merger, `3` invoice-generator, `4` ats-resume, `5` css-animator, `6` timesheet, `7` expense-pack, `8` cover-letter.
- `src/pages/index.astro` has a hard-coded `bentoSpanBySlug` map (5 entries) and a hint reading "Press 1–5 to jump" (stale relative to shortcuts 1–8).
- `matchToolForFile()` maps `image/*` → `image-compressor` and PDF → `pdf-merger`; used by universal drop + launch queue.
- `src/components/layout/CommandPalette.tsx` has `TOOL_ICON_MAP` with only 5 explicit entries; unknown slugs fall back to `Wrench`. It derives all tools from `TOOLS_REGISTRY`.

**Implication:** adding a registry entry + `src/pages/tools/<slug>.astro` automatically surfaces the tool in header nav, mobile nav, launchpad cards, filter tabs, and command palette. A new `daily` category only requires updating `ToolCategory`, `TOOL_CATEGORIES`, and `getToolsByCategory` consumers keep working.

---

## 4. Persistence & storage facts

### IndexedDB databases
| DB | Defined in | Contents |
|---|---|---|
| `localkit-db` (v1) | `src/lib/storage.ts` | `records` store (`id`, `category`, `name`, `updatedAt`, `payload`), index `by-category` |
| `localkit-transfer-db` (v2) | `src/lib/transfer.ts` | `localkit-transfer` store for cross-tool handoffs (15-min TTL) |
| `localkit-clients-db` | `src/tools/invoice-generator/clientDb.ts` | Invoice client directory |

- `RecordCategory` union in `storage.ts`: `invoices | resumes | animations | timesheets | expenses | cover-letters | jobs | flashcards | citations | grades | assignments | bills`. **Closed union — new tools must add their category here.**
- API: `saveRecord`, `listRecords`, `deleteRecord`, `exportAllData`, `importAllData`, `getStorageStats`, `wipeAllLocalData`.

### localStorage keys in active use
- `localkit_theme`, `localkit_pro_license`, `localkit_ad_pass`
- `localkit_vcard_qr_draft_v1`, `localkit_timesheet_timer`, `localkit_form_autofill_profile`, `localkit_pay_calculator_v1`, `localkit_contract_custom_rules`

### Backup / restore status — **PARTIAL, already exists**
- UI exists in `src/pages/index.astro` (Local Vault: Export JSON, Import JSON, Wipe All Local Data).
- `exportAllData()` / `importAllData()` in `storage.ts` only export/import the `records` store of `localkit-db`.
- **Not included** in JSON backup: `localkit-clients-db`, `localkit-transfer-db` (transfer DB is intentionally ephemeral; wiping clears it), and the `localkit_*` localStorage drafts/config keys listed above.
- `importAllData()` validates only `Array.isArray(parsed.records)` and puts records without a transaction-level schema/version check.

**Implication:** do **not** describe "unified JSON backup" as missing; describe it as existing-but-limited and extend it.

---

## 5. Cross-tool handoff bus facts (`src/lib/transfer.ts`)

- `TransferHandoffKind`: `'image-to-logo' | 'resume-to-cover-letter' | 'timesheet-to-invoice' | 'scan-to-pdf' | 'invoice-to-expense' | 'universal-drop'`
- `TransferTarget`: `'image-compressor' | 'pdf-merger' | 'invoice-logo' | 'cover-letter' | 'invoice-generator' | 'expense-tracker'`
- `TransferHandoffPayloadMap` defines typed payloads for each kind.
- API: `stageTransferFiles`, `stageTransferBlob`, `stageHandoffFiles`, `stageHandoffPayload`, `consumeTransferFiles`, `consumeHandoffFiles`, `consumeHandoffPayloads`, `clearAllTransfers`, `countPendingTransfers`.
- README claims working handoffs: Image Compressor → Invoice Logo, Timesheet → Invoice, ATS Resume → Cover Letter. `invoice-to-expense` and `expense-tracker` types exist — **verify actual producers/consumers before touching them**.
- Requested new handoffs (receipt OCR → expense-pack / split-bills, pdf-notes → flashcards, expense-pack → budget tracker, job-tracker → contract-checklist) are **not present** in the union and must be added explicitly.

---

## 6. Reusable capability audit (matches the requested feature list)

| Requested capability | Status | Verified evidence / notes |
|---|---|---|
| Local backup/export/import JSON | **PARTIAL** | Exists in `index.astro` + `storage.ts`; covers only `localkit-db.records`. No versioning, no localStorage drafts, no clients DB, no merge/replace options, no encryption. |
| Cross-tool handoffs | **PARTIAL** | Bus + types exist in `transfer.ts`; 3 documented flows work. New flows listed in §5 are absent. |
| Receipt OCR | **PRESENT** | Shared `src/lib/ocr-engine.ts` + `OcrLanguageSelect.tsx`; used by `split-bills/receiptOcr.ts` and `expense-pack` (`ExpensePackWorkbench.tsx` imports `parseReceiptText` from `split-bills/receiptParser.ts`). |
| `.ics` export | **PRESENT** | `src/lib/ics.ts` (`generateIcs`, `createIcsBlob`, `downloadIcs`). Used by `deadlines/icsExport.ts`, `job-tracker/jobExport.ts`, `invoice-generator/InvoiceGenerator.tsx`. Note: no `RRULE` support in `ics.ts`; it emits single `VEVENT`s. |
| CSV / DOCX / PDF / PNG exports | **PARTIAL / per-tool** | e.g. CSV exports exist in `pay-calculator/csvExport.ts`, `gpa-calculator/csvExport.ts`, `expense-pack/expenseCsv.ts`; DOCX in `ats-resume`, `cover-letter`, `citations`, `pdf-notes`; PDF in invoice/resume/expense/split; PNG in split-bills/vcard-qr/id-photo. Not consistent across every tool — audit per tool before claiming a gap. |
| Shareable PNG result cards | **PARTIAL** | `split-bills/splitMath.ts` exports `exportSplitSummaryPng` (used by `SplitBillsWorkbench.tsx`). `vcard-qr` exports QR PNG/SVG/print PDF. Pay breakdown, GPA, budgets have **no** PNG card today. |
| Sample / demo data | **WIDESPREAD — audit per tool** | Files include `split-bills/receiptOcr.ts` (`generateSampleReceiptPngFile`), `pdf-notes/sampleLecturePdf.ts`, `contract-checklist/sampleContract.ts`, `pdf-form-filler/sampleJobForm.ts`, `image-compressor/sampleGenerator.ts`; many tools have built-in presets/demo state. Do not claim "no sample data anywhere". |
| Student ↔ worker templates | **UNVERIFIED** | README mentions resume/cover-letter flows only. Must inspect `ats-resume`, `cover-letter`, `job-tracker`, `pay-calculator` before claiming templates are missing. |
| PWA / offline | **PARTIAL** | `public/manifest.webmanifest` exists (display standalone, 2 `file_handlers`, SVG icon only) and `src/lib/launch-queue.ts` consumes OS files. **No service worker exists** in `public/` or `src/` (no `serviceWorker` registration found). Do not claim the app works offline after reload. |
| Localization / currencies | **PARTIAL** | `src/lib/currencies.ts` has 29 currencies + `formatCurrencyAmount`, `roundCurrencyAmount`, `getCurrencyMeta`. `split-bills/types.ts` defines its own smaller `CurrencyCode` union (9 codes). No i18n framework. New tools should reuse `lib/currencies.ts` instead of a new union. |
| QR generation | **PRESENT (reusable)** | `qrcode` `^1.5.4` installed. `src/tools/vcard-qr/qrRenderer.ts` exports `renderQrToCanvas(canvas, payload, style, isPro)`, `generateQrPngBytes`, `generateQrPngBlob`, `generateQrSvgString`, `getEffectiveQrColors`, `getEffectiveErrorLevel`, `triggerBlobDownload`, `processUploadedLogoFile`. Functions take an arbitrary `payload` string but depend on `QrStyleConfig` from `vcard-qr/types`. |
| QR **scanning** | **ABSENT** | `BarcodeDetector` is not referenced anywhere; no decoder dependency in `package.json`. A scanner can only use native `BarcodeDetector` behind feature detection, or needs an approved new dependency. |
| Image → PDF | **PRESENT (inside pdf-merger)** | `PdfMerger.tsx` accepts `application/pdf,.pdf,image/jpeg,image/png` and converts images to centered A4 pages; `pdfImporter.ts` embeds via `pdf-lib`. |
| PDF → images | **PRESENT (inside pdf-merger)** | `buildPngZipBytes` in `pdf-merger/pdfExporter.ts`; `PdfMerger.tsx` "Export Selected PNG ZIP 2x". `pdfThumbnails.ts` renders via `pdfjs-dist`. |
| HEIC → JPG | **ABSENT** | No HEIC in accepted types or `image-compressor` MIME list; no HEIC decoder library. Only browsers/OS that natively decode HEIC (typically Safari) can decode via `createImageBitmap`/`<img>`. Any real HEIC support requires a new dependency decision. |
| Image compression | **PRESENT** | `image-compressor` with Web Worker `compressWorker.ts`, `upng-js`, target-size binary search (`lib/target-compress.ts`), `faviconPack.ts` (`zipSync` from `fflate`). |
| ID / passport photo | **PRESENT** | `image-compressor/IdPhotoStudio.tsx`, `idPhotoPresets.ts` (official sizes incl. 2x2 in, 35x45 mm, 3x4, 4x6, LinkedIn Square, print sheet). Extend presets instead of building a separate tool unless verified otherwise. |
| ZIP | **PRESENT (write only)** | `fflate` `^0.8.4` installed; `zipSync` used in `image-compressor/faviconPack.ts`, `image-compressor/ImageCompressor.tsx`, `pdf-merger/pdfExporter.ts`. `unzipSync` is **not used anywhere yet** — verify its type signature in `node_modules/fflate` before use. |
| Markdown preview | **ABSENT parser** | No Markdown package installed. Do not claim `marked`/`markdown-it`. Either hand-roll a safe subset renderer (no raw HTML injection) or request a dependency. |
| Pomodoro / focus timer | **PRESENT inside deadlines** | `src/tools/deadlines/PomodoroInspector.tsx` + `sound.ts`, task-attached 25/5 timer. A standalone timer does not exist. |
| OCR engine | **PRESENT** | `src/lib/ocr-engine.ts` (~34 KB) with `tesseract.js`; shared by split-bills and expense-pack. |
| Contract checklist rules | **PRESENT (8 rules)** | `contract-checklist/rules.ts` flags IP Assignment, Non-Compete, Unlimited Liability, Auto-Renewal, Extended Payment Terms, Termination, Confidentiality, Jurisdiction/Arbitration. No lease/tenancy rule set. |
| Privacy/PWA license gating | **PRESENT** | `getProStatus()`, `openProModal()`, `pro-status-changed` event in `src/lib/license.ts`; tools already follow this pattern. |

---

## 7. Conventions the implementing agent must follow (verified in repo)

1. **No code comments** in `.ts`, `.tsx`, `.astro`, `.css`, `.js` (`AGENTS.md` zero-comment policy).
2. **Blob binary safety**: wrap typed arrays as `new Blob([new Uint8Array(bytes)], { type })`.
3. **Object URL cleanup**: pair `URL.createObjectURL` with `revokeObjectURL`; call `bitmap.close()` on `ImageBitmap`.
4. **Errors**: catch corrupted/encrypted/invalid files and show inline error banners — no unhandled rejections.
5. **Pro gating**: `getProStatus()` + `openProModal()` + `pro-status-changed` listener (see any existing tool for pattern).
6. **Persistence**: `saveRecord` / `listRecords` / `deleteRecord` from `src/lib/storage.ts` with a category added to `RecordCategory`.
7. **SEO pages**: each `src/pages/tools/<slug>.astro` has `BaseLayout` with `title`, `description`, `SoftwareApplication` + `FAQPage` JSON-LD, and below-the-fold FAQ/privacy copy that only states implemented behavior.
8. **Styling**: zinc neutrals, `indigo-600` primary actions, full `dark:` support, responsive with no horizontal overflow; existing utility classes `.tabular-readout`, `.mono-num`, `.workbench-canvas` in `src/styles/global.css`.
9. **Tool layout**: split big tools into subcomponents inside `src/tools/<slug>/`; pure math/parsers in separate `.ts` modules; heavy work in a Web Worker with fallback where needed.
10. **Verification bar**: `npx astro check`, `npx tsc --noEmit`, `npm run build`, zero console errors on desktop + mobile (390×844) for affected routes.
11. **Transfer bus**: extending handoffs requires updating `TransferHandoffKind`, `TransferTarget`, and `TransferHandoffPayloadMap` together in `src/lib/transfer.ts`.
12. README has stale numbering/claims; do not treat README as authoritative for tool counts or features.

---

## 8. Explicit "do not claim / do not assume" list

- Do **not** claim HEIC decoding works unless a decoder is present and verified; never install `heic2any` or any dependency without asking first.
- Do **not** claim QR scanning works on all browsers; `BarcodeDetector` is Chromium/Android-centric and must be feature-detected with a visible fallback message.
- Do **not** claim live currency exchange rates; any FX tool is manual/offline rates entered or stored by the user, clearly labeled as not live.
- Do **not** claim PWA offline support or a service worker; none exists.
- Do **not** claim Markdown rendering via a library; none is installed.
- Do **not** claim full localization/i18n; only `src/lib/currencies.ts` formatting exists.
- Do **not** claim unified backup exists for all data; only the `records` store is backed up today.
- Do **not** invent tax brackets, statutory rates, legal clauses, or financial advice; calculators must show neutral "estimate / educational" disclaimers and only apply user-entered rates.
- Do **not** invent package APIs or export names; inspect `node_modules/<pkg>` type definitions or existing repo imports first.
- Do **not** rebuild features that already exist in this audit (e.g., image→PDF, PDF→PNG, ID photo presets, JSON export of records, `.ics` helper, QR PNG/SVG renderer). Extend or reuse them.
- Do **not** modify `/api/verify-license.ts`, `functions/api/verify-license.ts`, `license.ts` verification behavior, or add server-side processing.
