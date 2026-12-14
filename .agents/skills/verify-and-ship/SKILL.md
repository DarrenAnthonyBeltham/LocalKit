---
name: verify-and-ship
description: Runs full typechecking, Astro production build, PWA/SEO audit, and Browser Agent smoke tests across all 5 LocalKit tool routes before committing or deploying.
---

# LocalKit Verification & Release Audit

Execute this checklist sequentially and fix any failures before reporting completion.

## Step 1: Static & Type Verification
1. Run `npx tsc --noEmit`.
2. Run `npx astro check` (install `@astrojs/check` if missing).
3. Run `npm run build` and verify `dist/` builds cleanly with zero chunk/polyfill errors.

## Step 2: Zero-Comment & Hygiene Scan
1. Inspect modified `.ts`, `.tsx`, `.astro`, and `.css` files to ensure no code comments remain.
2. Verify no third-party tracking scripts or server file-upload calls were introduced.

## Step 3: Browser Agent Visual & Functional Audit
1. Start the local preview server (`npm run preview`).
2. Visit `/`, `/tools/image-compressor`, `/tools/pdf-merger`, `/tools/invoice-generator`, `/tools/ats-resume`, and `/tools/css-animator`.
3. On each route verify:
   - Zero uncaught console errors or failed network requests.
   - `Cmd/Ctrl + K` opens the Command Palette and navigates cleanly.
   - Theme toggle switches light/dark cleanly without broken contrast.
   - `Unlock Pro` modal opens and displays properly.
   - Mobile viewport (`390x844`) has no horizontal scroll overflow.

## Step 4: Output Summary
Provide a concise walkthrough listing fixed issues, verified routes, bundle sizes, and any manual environment variables required in Cloudflare Pages.