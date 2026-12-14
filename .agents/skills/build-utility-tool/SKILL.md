---
name: build-utility-tool
description: Implements or upgrades a client-side micro-utility tool in LocalKit with Web Workers, IndexedDB persistence, Pro gating, SEO schema, and zero-comment strict TypeScript. Do not use for Cloudflare Functions or deployment-only tasks.
---

# Build or Upgrade a LocalKit Utility Tool

Follow these steps whenever building a new tool or upgrading an existing one in `src/tools/`.

## Step 1: Audit Current Implementation
1. Read `src/lib/license.ts`, `src/lib/storage.ts`, `src/layouts/BaseLayout.astro`, and the target files in `src/tools/<tool>/` and `src/pages/tools/<tool>.astro`.
2. Identify missing packages and check `package.json` before installing anything.

## Step 2: Plan & Isolate Heavy Work
1. Keep UI state modular: split large tools into subcomponents inside `src/tools/<tool>/` (e.g., controls, preview, worker, exporters) rather than a single 800-line file.
2. Offload CPU-heavy image/compression work to a dedicated Web Worker (`new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`) with safe fallback if `OffscreenCanvas` is unavailable.
3. Ensure every `Blob` created from typed arrays uses `new Blob([new Uint8Array(bytes)], { type })`.

## Step 3: Free vs Pro Gating & Persistence
1. Subscribe to `pro-status-changed` so unlocking Pro updates the tool immediately without a page reload.
2. Trigger `openProModal()` whenever a free user clicks a locked Pro feature.
3. Store saved drafts, profiles, or presets in IndexedDB using `saveRecord`, `listRecords`, and `deleteRecord` from `src/lib/storage.ts`.

## Step 4: SEO & Page Metadata
1. Update the corresponding `src/pages/tools/<tool>.astro` with:
   - Accurate `<title>` and `<meta name="description">`.
   - `SoftwareApplication` and `FAQPage` JSON-LD structured data.
   - Concise below-the-fold FAQ and privacy explanation so crawlers index the route cleanly.

## Step 5: Code Hygiene & Verification
1. Verify zero comments exist in any modified or created source files.
2. Run `npx tsc --noEmit` and `npm run build`.
3. Open the dev server in the Browser Agent, test drag-and-drop/form interaction, confirm zero browser console errors, and test both light and dark modes.