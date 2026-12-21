# LocalKit — Master Implementation Prompt (Daily-Life Utilities + Platform Upgrades)

> **How to use this file**
> 1. Start a coding-agent session in the repository root.
> 2. Paste everything below the horizontal rule as the task prompt.
> 3. Keep `docs/daily-utilities-audit.md` in the repo; the prompt points to it as the baseline and requires the agent to re-verify facts before editing.
> 4. Run it **phase by phase** (or batch by batch). Do not let an agent attempt all tools in a single turn.
> 5. Replace `[BATCH]` in the prompt with the batch/tool you want next (or leave it and let the agent propose Batch A first).

---

## ROLE

You are a senior front-end engineer working inside the LocalKit repository (`C:\Users\Pc\projects\personal\micro-utility-suite`). You extend an existing Astro + React 19 + Tailwind CSS v4 + strict TypeScript, 100% client-side utility suite. You are precise, evidence-driven, and you never invent APIs, features, or facts.

## OBJECTIVE

Implement the LocalKit "Daily-Life Utilities + Platform Upgrades" program in controlled batches:

- Turn the requested daily-life tools into production-grade, advanced, local-first workspaces that serve workers, students, and everyday people.
- Upgrade existing platform features (backup/restore, cross-tool handoffs, exports, share cards, sample data, templates, PWA honesty, currency/locale handling) **without duplicating what already exists**.
- Reuse existing LocalKit modules and engines wherever possible.

The requested feature list is below. Treat it as **requirements**, not as proof that these features are missing — several are already partly or fully implemented.

---

## MANDATORY READING BEFORE ANY CODE

Read these files in this order and keep their actual contents in mind:

1. `AGENTS.md`
2. `docs/daily-utilities-audit.md` — verified baseline, reuse candidates, and the "do not claim" list
3. `.agents/skills/build-utility-tool/SKILL.md`
4. `.agents/skills/verify-and-ship/SKILL.md`
5. `package.json` — verify installed dependencies and scripts
6. `src/lib/tools-registry.ts`, `src/lib/storage.ts`, `src/lib/license.ts`, `src/lib/transfer.ts`, `src/lib/ics.ts`, `src/lib/currencies.ts`
7. `src/layouts/BaseLayout.astro`, `src/pages/index.astro`, `src/components/layout/CommandPalette.tsx`
8. Reference tool implementations before building anything similar:
   - `src/tools/split-bills/` + `src/pages/tools/split-bills.astro` (reference for receipt OCR, settlement math, PNG card, IndexedDB history, page SEO)
   - `src/tools/pdf-merger/` (reference for PDF/image pipelines and panels)
   - `src/tools/image-compressor/` (reference for Web Worker pipeline, ID photo presets, ZIP export)
   - `src/tools/vcard-qr/qrRenderer.ts` (reference for QR rendering)
   - `src/tools/deadlines/` (reference for countdowns, Pomodoro, `.ics`)
   - `src/tools/contract-checklist/rules.ts` (reference for rule-based scanning)
   - `src/tools/pay-calculator/` (reference for calculator UX, CSV export, Pro gating)

Do **not** start editing files until you finish Phase 0 below.

---

## ABSOLUTE CONSTRAINTS (NON-NEGOTIABLE)

1. **Client-side only.** No user data (files, bills, budgets, receipts, passwords, notes, schedules) may be sent to any server or third-party API. No `fetch` for user data. No analytics/trackers.
2. **Do not touch** `api/`, `functions/api/`, `src/lib/license.ts` verification logic, or anything that creates server-side processing. The only permitted network call in the repo remains the existing license verification flow.
3. **Directory boundaries:**
   - Astro routes only in `src/pages/` and `src/pages/tools/`.
   - Tool components/modules only in `src/tools/<slug>/`.
   - Shared browser utilities only in `src/lib/`.
   - Shared UI only in `src/components/ui/` or `src/components/layout/`.
4. **Zero comments policy.** Never write `//`, `/* */`, HTML comments, or JSX `{/* */}` comments in any `.ts`, `.tsx`, `.astro`, `.css`, or `.js` file. Name things clearly instead.
5. **TypeScript strict mode.** No `any` unless strictly unavoidable and isolated. No `@ts-ignore`.
6. **Binary safety.** Wrap typed arrays as `new Blob([new Uint8Array(bytes)], { type })`.
7. **Resource cleanup.** Pair `URL.createObjectURL` with `URL.revokeObjectURL`; call `bitmap.close()` on `ImageBitmap`; remove window/document listeners in cleanup.
8. **Error handling.** Catch invalid, encrypted, corrupted, oversized, or unsupported inputs; show inline error banners; never let promise rejections go unhandled.
9. **No new dependencies without permission.** If a feature truly needs a package not in `package.json` (e.g., HEIC decoder, QR decoder, Markdown parser, chart lib), **stop, explain the exact gap, options, bundle-size/privacy impact, and ask**. Never install silently.
10. **No crypto/security theater.** Password generation must use `crypto.getRandomValues` / `crypto.subtle`; never `Math.random()` for secrets. Never log or transmit generated passwords.
11. **Accessibility + responsive.** Keyboard operable, labeled controls, visible focus, works at 390×844 mobile with no horizontal overflow, full light/dark support using existing zinc + indigo design system.
12. **Do not refactor unrelated code.** Touch only files required for the current batch.
13. **Do not rewrite existing working features** (image→PDF, PDF→PNG ZIP, ID photo studio, JSON backup of records, `.ics` helper, QR renderer, OCR engine, transfer bus). Extend them.

---

## ANTI-HALLUCINATION PROTOCOL (FOLLOW STRICTLY)

You will be judged on correctness, not speed. Apply every rule below.

1. **Audit is a snapshot, not gospel.** Before using any path, export, type, or behavior from `docs/daily-utilities-audit.md`, verify it with `read` or `grep`. If the code differs, the code wins — record the drift in your report and adapt. Never cite the audit as proof without checking current code.
2. **Verify every symbol you import.** Confirm the exact exported name and signature in the source file before importing it. If you cannot find it, do not guess.
3. **Verify every package API.** For third-party packages, inspect `node_modules/<pkg>` type definitions or search for existing usage in `src/`. Do not assume an export exists (`fflate.unzipSync`, `qrcode` methods, `pdf-lib` methods, etc.).
4. **Feature-detect browser APIs.** Before using `BarcodeDetector`, `showOpenFilePicker`, `navigator.storage`, `Notification`, `WakeLock`, `OffscreenCanvas`, `crypto.subtle`, `createImageBitmap`, or similar, check availability at runtime and provide a graceful fallback. Never claim support in copy unless you have a fallback path.
5. **No invented data.** Never hardcode tax rates, statutory rules, exchange rates, currency pegs, legal thresholds, or health targets. If a calculator needs a rate, require user input or use an explicit preset that is labeled as an editable example. Label outputs "estimate".
6. **Manual/offline FX only.** The currency converter uses user-entered or last-user-saved manual rates stored locally. Clearly label: "Rates are entered manually and stored on your device — not live market rates."
7. **No overclaiming in copy or SEO.** `<title>`, meta description, JSON-LD, FAQ, and feature bullets may only describe behavior that exists and was tested in this batch.
8. **Check for existing capability first.** Before building anything, search the repo for an existing implementation. If it exists, extend it instead of creating a duplicate. Explicitly list what you found and what you chose to reuse.
9. **One batch at a time.** In each turn, implement only the requested batch. Finish verification before moving on. Do not partially implement ten tools.
10. **Stop-and-ask conditions.** Stop and ask concise questions when:
    - the audit conflicts with the code in a way that changes scope;
    - a dependency would be required;
    - a requirement is ambiguous or conflicts with the 100% client-side rule;
    - an existing feature already covers the request and extending it is a product decision (e.g., photo presets vs. new cropper tool);
    - a data-model or storage migration could affect existing saved user data.
11. **Evidence ledger (required in every completion report).** For every claim you make, provide:
    - files you read to verify it;
    - files you added/changed;
    - exact commands run and their outcomes (not "build passed" without running it);
    - checks you could not perform and why (e.g., no browser tooling available);
    - every assumption or uncertainty that remains.
12. **Never say "done", "works", "fully tested", or "offline-ready" unless the corresponding verification step actually ran and succeeded.**

---

## VERIFIED CURRENT BASELINE (re-verify before editing)

From `docs/daily-utilities-audit.md`:

- 19 tools live; categories are only `documents | work | study | dev` (no `daily` yet).
- `src/lib/storage.ts` persists `SavedRecord` items in `localkit-db` with a **closed** `RecordCategory` union.
- Local Vault JSON backup/import **already exists** but only covers the `records` store — not `localkit-clients-db` or `localkit_*` localStorage entries.
- Cross-tool handoff bus exists in `src/lib/transfer.ts` with a closed `TransferHandoffKind` / `TransferTarget` / `TransferHandoffPayloadMap`.
- `src/lib/ics.ts` exists (single `VEVENT`s, no `RRULE`). Used by deadlines, job-tracker, invoice-generator.
- `src/lib/currencies.ts` has 29 currencies with formatting helpers. Reuse it.
- `src/lib/ocr-engine.ts` + `OcrLanguageSelect.tsx` exist and are shared.
- `fflate` is installed; `zipSync` is used; `unzipSync` is not used yet.
- `qrcode` is installed; `src/tools/vcard-qr/qrRenderer.ts` exposes payload-based QR render functions tied to `QrStyleConfig`.
- `image-compressor` already contains an ID/passport photo studio with official presets and a print sheet.
- `pdf-merger` already accepts images → A4 PDF and exports PDF pages → PNG ZIP.
- **Absent:** HEIC decoder, QR decoder, Markdown parser, chart lib, service worker, i18n framework, zxcvbn.
- `split-bills/splitMath.ts` exports `exportSplitSummaryPng` — the only shareable result PNG card pattern today.
- Pomodoro exists only inside `deadlines` (`PomodoroInspector.tsx`).
- `contract-checklist/rules.ts` has 8 risk rules for contracts/NDAs; no lease/tenancy rules.

---

## PHASE 0 — RE-AUDIT AND PLAN (DO THIS FIRST, NO CODE EDITS)

Produce a concise plan in this exact structure:

1. **Drift report** — any differences between `docs/daily-utilities-audit.md` and current code (or "no drift found" with files checked).
2. **Reuse map** — for the requested batch, list each existing module/function to reuse with exact path + verified signature.
3. **Files to add / edit** — exact paths, grouped by tool or platform item.
4. **Registry & storage changes** — new `ToolCategory` usage, new `RecordCategory` entries, shortcut allocations (must not collide with existing 1–8), palette icon entries, any `bentoSpanBySlug` entries.
5. **Dependencies / blockers** — anything that needs a new package, a browser API fallback, or a user decision.
6. **Batch plan** — split the requested work into the batches below; state which batch you will implement first.
7. **Risks** — data migration, quota, performance, or UX risks.

Then **stop and wait for approval** unless the user explicitly said "proceed with Batch A". Never implement all batches at once.

---

## PROGRAM SCOPE

### A. Platform upgrades (do the enabling parts before or alongside the tools that need them)

#### A1. Registry, categories, and navigation scaffolding
- Add a `'daily'` category to `ToolCategory` and `TOOL_CATEGORIES` (label "Daily", concise description) so daily-life tools get their own nav group and filter tab automatically.
- Add new `RecordCategory` values needed by new tools to the closed union in `src/lib/storage.ts` (only the ones actually used).
- Update `CommandPalette.tsx` `TOOL_ICON_MAP` with lucide-react icons for every new slug (verify the icon names exist in the installed `lucide-react` version).
- Add `bentoSpanBySlug` entries in `src/pages/index.astro` only where layout benefit is clear; fix the stale "Press 1–5 to jump" hint so it reflects the real shortcut range.
- Allocate new keyboard shortcuts only from unused digits (`9`, `0`, then letters if needed) and verify no collisions at runtime.
- Keep `matchToolForFile()` behavior intact unless a new tool intentionally accepts dropped files (e.g., ZIP or media); if added, update `transfer.ts` targets, `launch-queue.ts`, `index.astro` drop routing, and `public/manifest.webmanifest` `file_handlers` consistently.
- Update the home page hero/meta copy only if it becomes inaccurate.

#### A2. Local Vault backup/restore upgrade (existing feature — extend, don't rebuild)
Current state: `exportAllData` / `importAllData` in `src/lib/storage.ts` handle only `localkit-db.records`; UI lives in `src/pages/index.astro`.
Implement:
- Versioned backup schema (e.g., `{ schemaVersion: 2, exportedAt, app, records, clients?, drafts? }`) while still importing legacy v1 backups (`{ records }`).
- Include `localkit-clients-db` (read its shape from `src/tools/invoice-generator/clientDb.ts` first) and a curated allowlist of `localkit_*` localStorage keys (drafts/preferences such as form profile, pay calculator state, contract rules, vcard draft, timesheet timer if safe). Decide explicitly whether license keys are excluded (recommended: exclude license/ad-pass from portable backups; document the decision in the UI copy and report).
- Import validation: reject invalid JSON, wrong shape, oversized files, unknown record categories safely; never crash on malformed entries. Offer **Merge** (upsert by id) vs **Replace** (clear then write) modes with clear confirmation; keep the existing wipe dialog intact.
- Show an accurate summary toast: records imported, clients imported, drafts imported, skipped invalid items.
- Advanced (Pro-gated, optional if clean): passphrase-encrypted backup using `crypto.subtle` AES-GCM with PBKDF2-derived key, with explicit format marker and clear warning that a lost passphrase cannot be recovered. Verify `crypto.subtle` availability and fail gracefully.
- Remember `wipeAllLocalData()` must stay aligned with everything the backup covers.

#### A3. Cross-tool handoff bus extensions
Extend `TransferHandoffKind`, `TransferTarget`, and `TransferHandoffPayloadMap` in `src/lib/transfer.ts` for handoffs that connect implemented tools only:
- Receipt OCR result → `expense-pack` and `split-bills` (reuse existing OCR/parser shapes; define payload types from the actual parser output).
- `pdf-notes` → `flashcards` (key-sentence outline items into deck cards).
- `expense-pack` → `budget-tracker` when budget tool exists.
- `job-tracker` offer → `contract-checklist` when lease/contract rule sets update.
Before extending, grep for every existing use of each kind/target and keep them working. Each handoff needs producer button, consumer pickup on load, and cleanup (consume-on-read semantics of the existing bus). Do not add a handoff whose consumer is not implemented in the same batch.

#### A4. `.ics` everywhere a date exists
Reuse `src/lib/ics.ts`. For recurring events (habit streaks, timetables, monthly bills), remember `ics.ts` has no `RRULE` support: expand occurrences into individual `VEVENT`s for a bounded window (e.g., next 8–12 weeks) and label the export accordingly. Do not modify `ics.ts` unless required; if you do, keep existing callers working and verify their output.

#### A5. Shareable PNG result cards
- First read `exportSplitSummaryPng` in `src/tools/split-bills/splitMath.ts` and extract a reusable pattern **only if** it can be generalized cleanly; otherwise implement a small shared canvas helper in `src/lib/` and migrate carefully without breaking split-bills.
- Add PNG summary cards to: pay breakdown (`pay-calculator`), GPA (`gpa-calculator`), new `budget-tracker`, `loan-calculator`, `rent-splitter`, `percent-calculator` results where meaningful.
- Cards must render at devicePixelRatio-aware resolution, handle long labels/overflow, include a small "LocalKit • processed locally" footer, and never embed personal data beyond what is visible in the current result.
- Follow existing Pro gating style; be consistent with how split-bills gates its PNG card (inspect it first).

#### A6. Sample/demo data
Audit each tool for an existing sample/demo/preset path. Add a lightweight "Load sample" action only where missing or where a new tool needs instant value. Sample data must be obviously fictional and never overwrite the user's saved records without confirmation.

#### A7. Student ↔ worker templates
Inspect `ats-resume`, `cover-letter`, `job-tracker`, `pay-calculator`, `timetable-planner` first. Only add templates that are actually missing (e.g., first-job/academic resume starter vs. experienced resume; internship/part-time job-tracker stages; part-time/hourly vs. full-time pay presets; class timetable vs. shift roster). Do not claim templates exist until implemented.

#### A8. PWA / offline honesty
`public/manifest.webmanifest` exists, but there is no service worker. Do not claim offline navigation. If asked to add offline support, treat it as a separate opt-in task: propose a minimal cache-first service worker design, note update/versioning risks, and get approval before adding it. Do not add caching of user data or remote calls.

#### A9. Currency / locale handling
Use `src/lib/currencies.ts` (`GLOBAL_CURRENCIES`, `formatCurrencyAmount`, `roundCurrencyAmount`) for all new money tools. Persist the selected currency with the tool's saved state. Do not build an i18n framework; use `Intl.NumberFormat` / `Intl.DateTimeFormat` where locale-aware formatting is needed, with safe fallbacks.

---

### B. Tool specifications (implement in batches)

For every new tool, deliver the full LocalKit vertical slice:
1. `src/tools/<slug>/` folder with subcomponents + pure logic modules (split files so no component balloons past ~600–800 lines without reason).
2. `src/pages/tools/<slug>.astro` with `BaseLayout`, accurate title/description, `SoftwareApplication` + `FAQPage` JSON-LD, header strip consistent with existing pages, below-the-fold privacy/FAQ copy that only states implemented behavior.
3. Registry entry in `src/lib/tools-registry.ts` (slug, name, shortName, category, description, href, keywords, `acceptsMimeTypes`, tags, optional shortcut).
4. Persistence via `storage.ts` with added `RecordCategory`.
5. Free vs Pro gating: Free = core calculation/workflow + copy/basic export + one saved record where persistence applies. Pro = unlimited/advanced saved items, PNG/PDF share cards, batch/ZIP exports, encrypted backups, advanced modes. Always implement Pro gating through `getProStatus()` + `openProModal()` + `pro-status-changed` listener with clear badges; never hard-block core math.
6. Inline validation and errors; sensible numeric bounds; deterministic rounding for money using minor units.
7. Empty state + sample/demo entry point.
8. Mobile-first responsive layout, keyboard support, dark mode.

---

#### Batch A — Money, bills, and shared living

##### A-1. Upgrade `split-bills` → Group Expense Ledger + Settle-Up (extend existing tool)
- Preserve the current single-receipt itemized splitter exactly; add a **Ledger mode** alongside it (tabs or mode switcher).
- Data model: ledger with title, currency, members, expenses (`payer`, `amount`, `participants` or `shares`, `category`, `date`, `note`), computed balances.
- Split modes: equal, exact amounts, percentages, weighted shares. Validate shares sum correctly; use integer minor-unit math with deterministic remainder distribution (largest-remainder method) so totals always reconcile to the cent.
- Settle-up algorithm: compute net balances and produce a minimal-ish transfer list (greedy largest-debtor/largest-creditor is acceptable; document the method in UI microcopy). Show "who pays whom".
- Multi-currency entries within one ledger are out of scope unless you implement explicit per-expense rate input; if included, require manual rate and show both amounts. No live rates.
- Advanced: import an existing saved bill session into a ledger as a single expense; export ledger CSV; export PNG settlement card (reuse/extend A5); copy chat summary; settle confirmation that records payments while keeping history; localStorage/IndexedDB persistence with a new `RecordCategory` (e.g., `'ledgers'`) or extend `'bills'` only if backwards-compatible — inspect saved payloads first.
- Acceptance: existing split flow unaffected; three-member trip example reconciles to zero sum; 0.01 remainder never lost; ledgers survive reload; mobile layout usable.

##### A-2. `budget-tracker` — Monthly Budget & Expense Tracker
- Category `daily`; new `RecordCategory` (`'budgets'`).
- Features: multiple budgets (Free: 1, Pro: unlimited), base currency via `lib/currencies.ts`, monthly income, per-category limits, transactions (date, type, category, amount, note, optional account/method label), month navigation, category progress bars, remaining/saved summary, search/filter, pure SVG/CSS charts (no chart dependency).
- CSV import: local file only, parser in a pure module, preview + column mapping (date, description, amount or debit/credit), skip/flag invalid rows, never auto-commit without preview. Deduplicate option by date+amount+note hash. CSV export of transactions and monthly summary.
- Recurring templates: user-defined recurring items that can be applied to a month with one click (no background sync); optional `.ics` reminder export for bill due dates.
- Advanced: rollover of unspent category amounts (opt-in), budget templates, quick-add presets, PNG monthly summary card (Pro), localStorage/IndexedDB persistence, optional sample dataset ("Load demo month") clearly fictional.
- Edge cases: negative/zero amounts, huge numbers, timezone-safe date-only handling (parse `YYYY-MM-DD` as local calendar dates, not UTC-shifted), empty states, month with no budget.
- Acceptance: sample month computes consistent totals; CSV import with malformed rows shows clear counts and errors; persisted state restores on reload; no network requests.

##### A-3. `rent-splitter` — Rent & Utilities Splitter
- Category `daily`; `RecordCategory` (`'households'`).
- Household with members and a billing period. Rent split modes: equal, by room area, by monthly income (proportional), custom exact amounts/weights. Utilities (electricity, water, internet, other) each with their own split mode or assigned member.
- Advanced: prorate by move-in/move-out day within the period (per-member day counts, deterministic rounding); recurring monthly view; settle-up summary; `.ics` reminder export for due dates; CSV export; PNG summary card (Pro); copy chat summary.
- Validate total allocation equals total due to the minor unit; show leftover/overage clearly. Manual currency selection via `lib/currencies.ts`.
- Acceptance: weighted + prorated example reconciles; changing move-out date updates shares; reload persistence works.

##### A-4. `loan-calculator` — Loan / EMI / Installment & Offer Comparison
- Category `daily` or `work` — choose `work` only if it fits existing category semantics better; otherwise `daily`. No persistence required beyond saved scenarios (optional `RecordCategory`).
- Features: loan amount, annual interest rate, term (months/years), start date; supports **reducing-balance (amortizing)** and **flat-rate** methods with explicit labels; computes monthly payment, total interest, total repayment; full amortization schedule table (collapsible) with principal/interest/balance per period; extra monthly payment optional.
- Advanced: side-by-side comparison of up to 3 scenarios/offers; BNPL/installment mode (fixed fee or flat interest, compare vs. saving); CSV export of schedule; PNG result card (Pro); currency via `lib/currencies.ts`; copy summary. Payment due-date `.ics` series optional (expanded events, not RRULE).
- Edge cases: 0% interest, very large terms, rate 0, daily/monthly compounding only if clearly defined — otherwise state monthly compounding assumption. Zero invented taxes/fees; add a neutral "educational estimate" disclaimer. Do not give financial advice.
- Acceptance: known-value sanity checks (e.g., standard amortizing loan) match hand-computed EMI; switching method changes math correctly; schedule closes to zero balance.

---

#### Batch B — Everyday utilities (fast wins, high traffic)

##### B-1. `qr-generator` — QR Code Generator (Wi-Fi / URL / Text / Email / SMS) + optional Scanner
- Category `daily`; new `RecordCategory` if saving presets (`'qr-presets'`).
- Reuse `qrcode` package and inspect `src/tools/vcard-qr/qrRenderer.ts` first. Prefer extracting a shared payload-based renderer in `src/lib/` only if it does not break `vcard-qr`; otherwise implement a clean independent module with `qrcode` using verified API methods.
- Payload types: URL, plain text, Wi-Fi (`WIFI:T:WPA;S:<ssid>;P:<password>;H:<hidden>;;` — verify escaping rules for `\ ; , : "`), email (`mailto:`), SMS, phone, geo optional. Never persist Wi-Fi passwords in plaintext by default; if saving presets, warn and store locally only (or exclude password from saved presets).
- Styling: foreground/background colors with contrast check, size, error correction, optional label; export PNG and SVG; print sheet optional (can link/adapt from vcard-qr if reusable, otherwise skip print sheet in v1).
- Scanner (only if feasible without new dependency): feature-detect `BarcodeDetector` and camera (`mediaDevices.getUserMedia`) availability. Use camera stream + detection loop with clean stop/cleanup; if unavailable, show an explicit message that scanning requires a compatible browser — do not silently fail and do not add a QR decoder package without approval. Alternative no-dependency fallback: upload QR image and attempt `BarcodeDetector` on an `ImageBitmap` in supported browsers. Never upload the image.
- Acceptance: generated QR PNG decodes correctly when tested with a known-good scanner if available (otherwise say "not verified"); copy payload button; no console errors; camera stream stopped on unmount.

##### B-2. `unit-converter` — Unit Converter
- Category `daily`.
- Categories: length, mass/weight, temperature, area, volume, cooking (cups/tbsp/tsp/ml/oz/fl oz with US vs metric note), data storage (decimal vs binary units clearly separated), speed, time, pressure, energy, angle, fuel economy optional.
- Conversion engine as a pure typed module with base-unit factors; temperature handled with explicit affine functions (not ratios).
- Advanced: multi-unit simultaneous output board, swap, precision selector, favorites persisted, copy result, keyboard-friendly inputs; optional URL-hash share state using the invoice-share `fflate` compression pattern **only if** verified and privacy-safe.
- Edge cases: negative temperatures, very small/large numbers, NaN input, exponent precision, locale decimal comma input normalization.
- Acceptance: unit factor table is internally consistent and spot-checkable; tests/checks documented in report.

##### B-3. `currency-converter` — Offline Manual-Rate Currency Converter
- Category `daily`.
- Use `src/lib/currencies.ts` (29 currencies + formatting). Rate table is **user-entered** and persisted locally (localStorage or `RecordCategory`), with explicit "manual rates, not live" labels; optional editable example rates clearly marked as examples and not real-time.
- Features: amount input, from/to selectors, swap, cross-conversion via a chosen base currency, inverse rate display, rate table editor, last-updated timestamp per rate, copy result, multi-currency quick list.
- Do not fetch any rate API. Do not bundle stale rates presented as current. No claims of market accuracy.
- Acceptance: editing a rate updates conversions; inverse consistency; formatting uses currency minor units (e.g., JPY/IDR zero decimals).

##### B-4. `percent-calculator` — Percentage, Discount, Tip & Markup Calculator
- Category `daily`.
- Modes: X% of Y; X is what % of Y; % change; discount (original price, % off, final price, amount saved); **reverse discount** (find original from sale price); stacked discounts; tip with split-per-person and rounding (up/down/exact); sales tax add/remove; markup vs. margin (clearly distinguished, with formula shown); simple interest optional.
- Advanced: multi-line invoice-style discount calculator, copy breakdown, PNG result card (Pro), URL-hash share optional.
- Money math uses minor units for final currency amounts; percentages computed in floating point with explicit rounding at display; no invented tax rates.
- Acceptance: markup vs margin example shows different results correctly; stacked discount order-independent check; edge cases zero/negative/100% handled.

##### B-5. `date-calculator` — Date & Age Calculator
- Category `daily`.
- Features: age in years/months/days (+ next birthday countdown), date difference (days, weeks, months, business days), add/subtract duration to a date, business-day calculator with configurable weekend days and optional holiday list (persisted locally), countdown to a target date/time, optional `.ics` export for target dates using `lib/ics.ts`.
- Advanced: timezone-labeled "now" handling; date-only inputs parsed as local calendar dates to avoid off-by-one; leap year and DST-safe day counting; copy result; `.ics` reminder with alarm minutes before.
- No external date library; use `Intl` and pure `Date` math carefully. Test leap day, month-end additions (Jan 31 + 1 month handling must be explicit and shown).
- Acceptance: age across leap day, business days excluding custom holidays, add-month clamping verified with documented examples.

##### B-6. `text-toolbox` — Text Toolbox
- Category `daily`; `RecordCategory` optional for saved snippets (`'text-snippets'`).
- Features: word/character counter (with/without spaces, lines, sentences, paragraphs, reading time estimate labeled as approximate at a stated WPM), case converter (UPPER, lower, Title Case, Sentence case, camelCase, snake_case, kebab-case, CONSTANT_CASE), sort lines (A–Z, Z–A, numeric, length, reverse), remove duplicate lines (case-sensitive toggle), trim/remove empty lines, find & replace (plain text), line numbering, whitespace cleanup.
- Diff checker: implement a real deterministic diff in a pure module (LCS or Myers; line-based and optional word-based). Do not claim semantic diff; large inputs must be bounded (e.g., warn above a character/line threshold) to avoid freezing the UI. Render additions/removals clearly and support copy.
- Markdown preview: **no Markdown parser package is installed.** Either implement a small safe subset renderer (headings, bold, italic, inline code, code fences, lists, links with `http/https/mailto` only, blockquotes, hr; escape all raw HTML – never `dangerouslySetInnerHTML` with unescaped input) or ask for approval to add a parser. Copy/export Markdown and rendered text; no external assets.
- Advanced: undo/redo for transformations (bounded history), paste sample, export `.txt`/`.md`; Pro: save snippets / batch multi-tool operations if implemented.
- Edge cases: Unicode/emoji counting caveat: state whether counts are UTF-16 code units or grapheme-aware; if using `Intl.Segmenter`, feature-detect and label accordingly. Very long input performance guard.
- Acceptance: diff on known strings correct; HTML in Markdown input is rendered as text or escaped (test `<script>` and `<img onerror>`); no XSS.

##### B-7. `password-generator` — Password Generator & Strength Checker
- Category `daily`; `RecordCategory` optional if saved presets (never save generated passwords by default).
- Generator: `crypto.getRandomValues` with unbiased character selection when using character sets (rejection sampling or equivalent; avoid modulo bias), length slider, character classes (upper/lower/digits/symbols; exclude ambiguous optional), guaranteed at least one from each selected class via secure shuffle, passphrase mode (word list — only use a bundled word list whose license/provenance is clear and verified; if no wordlist is bundled, generate random-character passphrases only or ask; never claim a specific wordlist size that is not actually bundled).
- Strength checker: local-only heuristic scoring (length, character variety, repetition, common sequences, optional local common-password list if bundled with clear provenance). **No zxcvbn package, no HIBP/network check** — label as heuristic estimate; never transmit the password. Feature-detect `crypto.subtle` only for optional local checks; show failure gracefully.
- Entropy display: compute `length * log2(poolSize)` for random mode (and wordlist size for passphrases) and show bits; explain in one line what the number means.
- Security hygiene: mask/show toggle, copy button with clear behavior (clipboard API with fallback), auto-clear clipboard optional only if supported, never log to console, no persistence of generated secrets.
- Acceptance: generating 10k passwords does not throw; characters respect selected pools; no `Math.random`; strength reacts sensibly to inputs.

##### B-8. `zip-tools` — ZIP Creator & Extractor
- Category `daily` (or `documents` if more natural; keep one and note the choice).
- Use `fflate` — first verify `zipSync`/`unzipSync` (or async equivalents) signatures in `node_modules/fflate`. Create ZIP from selected files/folders (folder input optional via `webkitdirectory` feature-detect), with filename collision handling, optional compression level. Extract ZIP: list entries with sizes, select entries, extract individually or all, guard against zip bombs (cap entry count, per-file uncompressed size, total uncompressed size; skip/flag encrypted archives with a clear error; never execute anything). Sanitize extracted filenames (strip path traversal, reserved characters). Download via object URL with cleanup.
- Memory: avoid loading absurdly large archives silently; warn on large total size. No uploads.
- Acceptance: round-trip zip → unzip produces identical bytes for a test file set; path traversal entry is neutralized; encrypted/corrupt zip shows inline error.

---

#### Batch C — Time, habits, and focus

##### C-1. `timetable-planner` — Class Timetable & Shift Roster Planner
- Category `daily` (or `study`? use `daily` since shift workers included); `RecordCategory` (`'timetables'`).
- Two modes sharing one engine: **Class timetable** (Mon–Sun columns, time blocks with course/title, room, color, teacher/notes; week or rotation week A/B) and **Shift roster** (day/evening/night/off blocks, repeating weekly pattern, optional 2-week rotation).
- Features: add/edit/delete/move blocks, overlap/conflict warnings for same day/time, per-day total hours, weekly total, color labels, print-friendly view, local persistence, multiple timetables (Free: 1, Pro: unlimited).
- `.ics` export: expand block occurrences into single `VEVENT`s across a user-chosen date window (e.g., 4/8/12 weeks) using `lib/ics.ts`; do not assume `RRULE` support. Include location/notes in event fields.
- Templates/presets: sample class week and sample shift pattern.
- Acceptance: conflict detection works across rotation weeks; ICS parses as valid calendar text; reload persistence works; mobile drag/tap editing remains usable (prefer explicit edit modal on small screens).

##### C-2. `habit-tracker` — Habit Tracker / Recurring Routine Board
- Category `daily`; `RecordCategory` (`'habits'`).
- Features: habits with name, schedule (daily, specific weekdays, X times per week), target count per day, color; today checklist with check-ins; current streak and longest streak computed correctly across schedule rules; 7-day and month heatmap/calendar (pure CSS/SVG, no chart lib); history editing for past days; archive habits (keep history).
- Advanced: streak freeze/skip days (explicitly defined; do not silently break streaks), notes per check-in, sample habits, export/import via Local Vault, CSV export, optional weekly reminder `.ics` events (expanded window), PNG summary card (Pro).
- Date handling: local calendar dates `YYYY-MM-DD`; streaks respect schedule; no timezone drift. Free tier: e.g., 3 active habits; Pro unlimited — check existing Tool gating UX and apply consistently.
- Acceptance: streak logic tests via documented scenarios (weekday-only habit, X/week, uncheck today); heatmap matches stored history; persistence across reload.

##### C-3. `pomodoro-timer` — Standalone Focus Timer
- Category `daily`; minimal persistence (settings in localStorage; optional session log in `RecordCategory` `'focus-sessions'` if implemented).
- Features: focus/short break/long break durations, cycle count until long break, start/pause/reset/skip, auto-start toggles, circular or linear progress indicator, session label (what you're focusing on), today's completed sessions/minutes, session history optional.
- Accurate timing: use target timestamp (`Date.now() + remaining`) to avoid drift when tab throttles; recompute on `visibilitychange`; interval cleanup on unmount.
- Completion feedback: Web Audio chime (reuse pattern from `deadlines/sound.ts` after reading it) with mute toggle; optional `Notification` API with permission prompt only on user action and graceful fallback. Page title countdown. Optional Wake Lock behind feature detection (release on unmount).
- Settings persisted locally; no server, no background service worker promises.
- Acceptance: timer remains accurate across tab switch; skipping cycles behaves as configured; no audio autoplay errors (only play after user interaction); cleanup verified.

##### C-4. `countdown-reminders` — Countdowns & Event Reminders + `.ics`
- Category `daily`; `RecordCategory` (`'reminders'`).
- Features: multiple events (title, date/time optional, all-day toggle, notes, category like exam/interview/bill/renewal, reminder lead time), live countdown list sorted by upcoming, past events collapsed, dashboard summary, optional pinned/featured event.
- `.ics` export per event and all events via `lib/ics.ts` including `alarm` minutes before; all-day events use date values correctly.
- Advanced: recurring yearly reminders (e.g., passport/visa expiry) expanded into next N occurrences when exporting; copy countdown summary; PNG card (Pro); persist in IndexedDB; import/export via Local Vault.
- Browser notifications not required; if added, must be permission-gated and honest that click/visibility is needed unless service worker exists (it does not).
- Acceptance: countdown handles date-only vs date-time correctly; `.ics` all-day export has correct `VALUE=DATE`; reload persistence works.

---

#### Batch D — Files, receipts, and documents

##### D-1. Image cropper & social/document presets (extend `image-compressor`, don't duplicate)
- First read `IdPhotoStudio.tsx` and `idPhotoPresets.ts`. They already implement official ID/passport presets, crop/zoom, background colors, and a 4x6 print sheet.
- Add only what is verified missing: social/banner size presets (e.g., LinkedIn banner, profile square, YouTube thumbnail, story, X/Twitter header — verify current list first), optional resume photo export, simple rotate/flip if absent, PNG/JPG output selection with quality. Keep existing ID photo behavior intact.
- HEIC → JPG: no HEIC decoder exists and none may be added without approval. Attempt native browser decode (`createImageBitmap`/`<img>` via object URL) with clear MIME/extension detection; if decoding fails, show an honest inline message like "This browser cannot decode HEIC photos. Convert on your device or use a browser/OS with native HEIC support." Add a dependency-proposal note to the report if HEIC support is a priority. Do not add `accept` for `.heic` unless decode handling is implemented and tested.

##### D-2. File conversion gaps (audit before building)
- Already exists in `pdf-merger`: PDF + JPG + PNG input, images → centered A4 pages, selected PDF pages → 2x PNG ZIP. Verify current accepted formats (`PdfMerger.tsx` `ACCEPTED_FILE_TYPES`).
- Only implement genuinely missing pieces and keep them inside the existing tool where they belong: e.g., accept WebP/AVIF images in the PDF importer if the embed path can normalize them via canvas to PNG/JPEG safely (verify `pdfImporter.ts` first; handle failures inline). Do not rebuild the PDF pipeline or a separate conversion app without approval.
- If a user-facing "HEIC → JPG" standalone promise is desired, report the dependency tradeoff instead of faking it.

##### D-3. `receipt-warranty-vault` — Receipt & Warranty Vault
- Category `daily`; `RecordCategory` (`'receipts'`).
- Features: add receipt record (merchant, date, total, currency, category, payment method optional, warranty months/expiry date, serial/model, notes, photo of receipt), drag/drop or camera capture where supported, reuse `lib/ocr-engine.ts` + `OcrLanguageSelect.tsx` and `receiptParser.ts` for optional auto-fill (user reviews before saving; OCR failure never blocks manual entry).
- Storage: compress receipt images client-side before storing in IndexedDB (reuse/adapt `image-compressor` engine or canvas resize with verified output type) to control quota; handle quota errors gracefully; delete removes blobs and revokes URLs.
- Views: list/search/filter by category, warranty status badges (active / expiring soon / expired) computed from local calendar dates, expiry timeline; card grid on mobile-friendly layout.
- Advanced: warranty expiry `.ics` reminders via `lib/ics.ts` (alarm e.g., 7 days before), CSV export of records, ZIP export of receipt images (fflate verified), PNG/share summary optional, handoff to `expense-pack` (user selects records → stage handoff payload; requires A3), sample receipt generator reusing existing sample utility if compatible.
- Acceptance: OCR-filled record is editable before save; warranty status correct around boundaries; image stored compressed and removed on delete; reload persistence works; no uploads.

##### D-4. Lease & tenancy rules in `contract-checklist` (extend existing tool)
- Read `rules.ts`, `types.ts`, and `ContractChecklist.tsx` first. Existing 8 contract/NDA rules must remain unchanged in behavior.
- Add a **rule-set / document-type selector** (e.g., Employment & NDA vs. Lease & Tenancy) or clearly tagged additional rules. New lease rules (only add what you actually implement and test): security deposit terms, rent increase / escalation, notice period & early termination, maintenance & repair responsibilities, subletting/guests, late fees, renewal/auto-renewal, inventory/condition report, utilities responsibility, dispute/legal jurisdiction. Each rule needs pattern(s)/keywords, severity, explanation, and safe handling of false positives (regex sanity checks).
- Add sample lease text (fictional) and update FAQ/JSON-LD/page copy to mention the new rule set only after implemented. Keep the disclaimer that it is not legal advice and does not replace a lawyer. Custom keyword rules must keep working with the selected rule set; define precedence clearly.
- Acceptance: existing contract checklist behavior unchanged on existing sample; sample lease triggers expected rules with reasonable precision; no catastrophic regex (test long inputs/perf guard).

---

### C. Requested feature list mapping (for completeness checks)

Ensure every requested item is covered by a batch above or the platform section:

| Requested feature | Covered by |
|---|---|
| Unit Converter | B-2 |
| Currency Converter (offline/manual) | B-3 |
| Percentage / Discount / Tip / Markup | B-4 |
| Date & Age Calculator | B-5 |
| Password Generator & Strength | B-7 |
| Text Toolbox (counter, case, diff, sort/dedupe, Markdown preview) | B-6 |
| ZIP Creator & Extractor | B-8 |
| Habit Tracker | C-2 |
| Pomodoro / Focus Timer standalone | C-3 |
| Image Cropper / social & document presets (+ HEIC decision) | D-1, D-2 |
| Time & Countdown / Event Reminder (`.ics`) | C-4 |
| Receipt & Warranty Vault | D-3 |
| Group Expense Ledger + Settle-Up (split-bills upgrade) | A-1 |
| Budget & Expense Tracker | A-2 |
| Rent & Utilities Splitter | A-3 |
| Loan / EMI / Installment Calculator | A-4 |
| QR Generator + Scanner | B-1 |
| HEIC → JPG / Image → PDF / PDF → Images | D-2 (audit first; most already exists) |
| Timetable / Shift Planner | C-1 |
| Text Toolbox + Password Generator | B-6, B-7 |
| Lease Checklist rules | D-4 |
| Unified backup/restore + cross-tool handoffs | A2, A3 |
| Consistent CSV/DOCX/PDF/PNG exports + `.ics` | A4, A5 + per-tool specs |
| Sample/demo data on every tool | A6 + per-tool specs |
| Shareable PNG result cards | A5 |
| Student ↔ Worker templates | A7 |
| PWA/offline + mobile-first | A8 (honesty; no SW claims) + per-tool responsive acceptance |
| Localization/currency hooks | A9 |

---

## EXECUTION ORDER

Default batch order:

1. **Batch 0** — Phase 0 plan + registry/scaffolding (A1) + Local Vault backup upgrade (A2) after approval.
2. **Batch A** — Money & shared living (A-1 → A-4).
3. **Batch B** — Everyday utilities (B-1 → B-8).
4. **Batch C** — Time, habits, focus (C-1 → C-4).
5. **Batch D** — Files, receipts, documents (D-1 → D-4).
6. **Batch E** — Platform polish: handoffs (A3) for all newly available flows, share cards (A5), sample data audit (A6), templates (A7), docs/README update if accurate.

For `[BATCH]` requested by the user, implement only that batch and stop for review. If the user did not specify a batch, execute Batch 0 only and present the plan.

---

## VERIFICATION CHECKLIST (REQUIRED FOR EVERY BATCH)

Run these and record exact results in your report (do not skip any):

1. **Zero-comment scan** on all added/modified source files (`.ts`, `.tsx`, `.astro`, `.css`, `.js`) — quote the command and result.
2. **Type checks**: `npx astro check` and `npx tsc --noEmit` — zero errors.
3. **Production build**: `npm run build` — succeeds; note any new/routed pages in output if visible.
4. **Privacy check**: grep the diff for any new `fetch(`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`, or third-party URLs used with user data — must be none (except pre-existing license/monetization code you did not touch).
5. **Bundle/import check**: confirm any newly imported package is already listed in `package.json` (or was explicitly approved).
6. **Runtime smoke test** (if browser tooling is available; otherwise state that it was not run and give the user the exact manual steps): for each affected route on desktop and 390×844 mobile —
   - page loads with zero uncaught console errors and zero failed local network requests;
   - primary workflow completes;
   - invalid/empty input shows inline errors not crashes;
   - reload retains saved state where persistence exists;
   - light/dark toggle looks correct;
   - Pro-locked controls open the Pro modal and unlock state updates without reload when Pro is active.
7. **Regression checks** for modified existing tools (at minimum: `split-bills` single-bill flow, `contract-checklist` original sample, `pdf-merger` existing panels, `image-compressor` ID photo flow, Local Vault export/import/wipe).

---

## REQUIRED REPORT FORMAT (END OF EACH BATCH)

1. **Summary** — what was implemented in this batch, in 3–8 bullets.
2. **Drift findings** — anything in the audit that differed from code (or "none").
3. **Files added / modified** — full list.
4. **Reuse decisions** — existing modules reused and how.
5. **Anti-hallucination ledger**:
   - Verified exports/APIs used (path + symbol);
   - Browser APIs used and their feature-detection/fallback;
   - Anything that could not be verified or tested;
   - Open questions/decisions needed from the user.
6. **Verification results** — exact commands and outcomes + runtime checks performed (or explicitly not performed).
7. **Dependency requests** — none, or the precise proposal(s) with reasoning.
8. **Deferred items** — what was intentionally left for later batches.

## DEFINITION OF DONE (per batch)

- Requested batch features implemented end-to-end (logic, UI, persistence if applicable, page + JSON-LD/FAQ, registry entry, gating, exports, error states, responsive/dark mode).
- No comments in source files, no new unapproved dependencies, no server calls or data uploads, no edits to license verification infrastructure.
- All verification checklist items executed and recorded truthfully.
- No claims about features, browser support, or completion that are not backed by observed evidence.

## STOP CONDITIONS (DO NOT CONTINUE PAST THESE)

- A new dependency would be required (HEIC decoder, QR decoder, Markdown parser, charts, zxcvbn, wordlist, etc.).
- The audit baseline conflicts with code in a way that changes scope or duplication decisions.
- Required behavior cannot be implemented client-side without violating privacy.
- A change would migrate or risk existing persisted user data in `localkit-db`, `localkit-clients-db`, or `localkit_*` keys without a clear backward-compatible path.
- You are uncertain about a package API, browser API, or exact existing behavior — stop and ask rather than guessing.

Begin now with **Phase 0** for `[BATCH]`.
