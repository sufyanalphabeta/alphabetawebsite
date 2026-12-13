# RC3 — Handover, RC2 completion and AlfaBeta Commerce page

Branch `redesign/direction-06`. Nothing committed, pushed, merged or deployed in this phase.
Stack (verified): pnpm workspace · `apps/web` React 19 + Vite 6 + TanStack Router (client-rendered SPA, nginx in Docker) · `apps/cms` Strapi 5.65 + PostgreSQL.

## State found (2026-12-10)

- RC1 evidence present in `screenshots/rc1/`. RC2 was partly done: seed sources (`seed.ts`, `seed-phase6.ts`) already removed from the CMS bootstrap; guarded SQL `scripts/rc2-clean-local-seed.sql` written; mobile home Lighthouse 70–80.
- The guarded cleanup had been applied only to the Docker Postgres (port 5433). Local Strapi (`apps/cms/.env`) uses the **native** Postgres on 5432, which still served all demo records.
- Production CMS (read-only check) still contains the demo content — see `docs/production-content-cleanup-ar.md`.

## Done in RC3

Performance
- Homepage: only `site-setting` and `pages` block the first render; products, services, industries and FAQs stream in via `Await`.
- Removed the opacity fade-in from the hero copy (it delayed LCP).
- Build plugin `criticalHintsPlugin` (vite.config.ts): `preconnect` to the CMS origin and preload of the Arabic 400/700 fonts. CLS on mobile home went from 0.109 to 0.
- `manualChunks`: all lucide icons in one `icons` chunk (route splitting had emitted ~12 tiny icon chunks).
- Note: `defineConfig` must stay in object form. The function form silently disabled TanStack route code splitting.

Accessibility: `text-slate-400` text (2.8:1) replaced by `text-slate-500`; product-tab numbers, footer copyright, Commerce step numbers fixed.

Content/seed: native local `alphabeta_dev` backed up (`D:\alphabetawebsite-local-backups\alphabeta_dev_pre_claude_seed_cleanup_2026-12-11.dump`) and cleaned with the guarded script. Local CMS now: 7 products, 1 real client, 0 testimonials/partners/stories/downloads, no "15,000" claims.

Dependencies: overrides `dompurify ^3.5.1`, `minimatch ^11.0.12` (lockfile backup in the local-backups folder). `pnpm audit --prod`: 24 high / 12 moderate / 0 critical, all inside Strapi (`tar` <8 ×22, `zod` 3, `react-router` 6). Each needs a major upgrade that Strapi 5.66 does not ship yet. Web app: 0.

Navigation: software mega menu, mobile menu and footer now list the products **published in Strapi** (`app/lib/navigation.ts`, idle-time fetch, static fallback). POSFlow (published in production) therefore links to its own page and gets its glass artwork.

AlfaBeta Commerce
- New page `/commerce` (`app/routes/commerce.tsx`), config `app/lib/commerce.ts`, contact topic `/contact?topic=commerce`.
- Homepage section, top bar, mobile menu and footer link to `/commerce`. Sitemap updated (`/commerce`, `/software/posflow`).
- Env: `VITE_COMMERCE_PUBLIC_URL`, `VITE_COMMERCE_SIGNUP_URL` (Dockerfile ARGs; compose `COMMERCE_PUBLIC_URL`, `COMMERCE_SIGNUP_URL`). Both empty: create-store button = Commerce inquiry. See `docs/commerce-integration.md`.

nginx: `.webp/.avif` cached 7 days (unhashed design assets).

## Verification (all on 2026-12-10/11)

- `pnpm typecheck` (web + cms): pass. `pnpm --filter @alphabeta/cms build`: pass. Web build: pass.
- `pnpm lint`: **not runnable**, because eslint is not installed or configured in either app (pre-existing).
- No unit-test suite exists in the repository.
- Browser suite `scripts/rc3-browser-suite.mjs` against the production-mode preview (local CMS): 24 routes × 6 widths = 144/144; 45/45 internal links; 41/41 interactions (mega menu = CMS products, mobile menu, filters, dark mode, Commerce CTAs, forms with intercepted submissions). Results: `screenshots/rc3/browser-suite.json`.
- Docker image `alphabeta-web:rc3` (production args): nginx config valid; routes 200; `/design-lab` 404 + noindex; immutable caching on hashed assets.
- Lighthouse (local, simulated throttling): `screenshots/rc3/lighthouse/summary.txt`. Mobile perf 79–98, desktop 99–100, A11y/BP/SEO 100.

## Remaining / decisions

- Mobile LCP on media-heavy pages is 3.8–4.6 s (simulated). The remaining cost is client-side rendering itself. The next step would be build-time pre-rendering of public routes, which is an architecture change that needs approval.
- Production CMS content cleanup (owner, via Strapi admin, after backup).
- Legacy/duplicate products published in production: `software-product`, `erp-system`, `insurance-management-system`, `medical-management-system`. Owner to confirm or unpublish.
- No service detail route: the Service schema has only name/description. Adding detail fields is a schema change and needs approval.
- Commerce page copy is in code; a Strapi single type would need schema approval.

## Resume commands

```
# preview build against local Strapi through the 8095 proxy
cd apps/web && VITE_STRAPI_URL=http://127.0.0.1:8095/cms-preview VITE_CDN_URL=http://127.0.0.1:8095/cms-preview pnpm build
pnpm exec vite preview --host 127.0.0.1 --port 8095
# browser suite (repository root)
PLAYWRIGHT_MODULE=<npx-cache>/playwright/index.mjs node scripts/rc3-browser-suite.mjs
```
