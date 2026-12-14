---
description: Core architecture, zero-server constraints, TypeScript rules, and quality bar for LocalKit (Astro 5 + React 19 + Tailwind CSS v4 + Cloudflare Pages).
---

# LocalKit — Workspace Agent Rules

## 1. Architecture & Non-Negotiable Constraints
- **Stack:** Astro 5 (`output: 'static'`), React 19 islands (`client:load` or `client:visible`), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript strict mode, Cloudflare Pages Functions (`/functions/api/*`).
- **100% Client-Side Processing:** Never upload user images, PDFs, invoices, or resumes to any server or third-party API. All transformations must execute locally in the browser (Canvas, Web Workers, WASM, IndexedDB, localStorage).
- **Directory Boundaries:**
  - Astro routes ONLY in `src/pages/` and `src/pages/tools/`.
  - React interactive tool components ONLY in `src/tools/<tool-name>/`.
  - Shared layout/modals in `src/components/layout/`.
  - Shared browser utilities in `src/lib/`.
  - Cloudflare Pages Functions ONLY in `functions/api/`.

## 2. Strict Code & TypeScript Standards
- **Zero Comments Policy:** Never output code comments (`//`, `/* */`, HTML comments, or JSX `{/* */}` comments) in any `.ts`, `.tsx`, `.astro`, `.css`, or `.js` file. Write clean, self-documenting code with clear variable and function names.
- **TypeScript 5.7+ Binary Safety:** Always wrap `Uint8Array` buffers from `pdf-lib`, `fflate`, or `upng-js` as `new Uint8Array(buffer)` before passing to `new Blob([...])` to prevent `TS2322` (`ArrayBufferLike` vs `BlobPart`).
- **Memory Cleanup:** Always pair `URL.createObjectURL()` with `URL.revokeObjectURL()` and call `bitmap.close()` on `ImageBitmap` instances.
- **Error Handling:** Gracefully catch encrypted/corrupted PDFs, invalid JSON imports, and unsupported file types with inline UI error banners instead of unhandled promise rejections.

## 3. UI & Design System
- Follow a crisp, high-contrast SaaS utility aesthetic using `zinc` neutrals and `indigo-600` primary actions with full `dark:` class support.
- Every interactive page must support responsive mobile, tablet, and desktop layouts without horizontal overflow.
- Gate Pro features consistently via `getProStatus()` and `openProModal()` from `src/lib/license.ts`, reacting to the `pro-status-changed` window event.

## 4. Verification Bar (Required Before Finishing Any Task)
1. Run `npx astro check` and `npx tsc --noEmit` — zero errors allowed.
2. Run `npm run build` — production static bundle must succeed cleanly.
3. Verify affected routes in the built-in Browser Agent on desktop and mobile viewports, confirming zero console errors and working Free/Pro UI flows.