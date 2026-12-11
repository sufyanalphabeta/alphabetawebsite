# Pre-rendering experiment — software pages

> **Superseded by the integration:** `docs/redesign/prerender-integration-ar.md` (build-time rendering in Node inside the Docker build, failing builds, rebuild webhook). The browser-capture mode described below was removed from `app/main.tsx`; its capture script `scripts/prerender/prerender.mjs` was removed (see commit a35b115 for it); `scripts/prerender/` now holds only local test tools (static/CMS test servers, hydration and freshness checks).

Branch `experiment/prerender-software` (local, from `a8bde64`). Isolated: nothing on `redesign/direction-06` changed, and nothing was pushed or deployed. Evidence is in `screenshots/prerender-experiment/`.

## Scope

`/software` and the 7 published product pages (8 pages). All other routes stay client-rendered.

## How it works

1. Normal `vite build`, served locally.
2. `scripts/prerender/prerender.mjs` opens each route in headless Chrome with a capture flag. After the router has loaded its live Strapi data, `app/main.tsx` produces React's own server markup (`renderToString`). The script writes it to `dist/software.html` and `dist/software/<slug>.html`, together with the page title and meta description.
3. In the visitor's browser (`app/main.tsx`), a page carrying `data-prerendered`:
   - loads the route code and **live** CMS data;
   - then **hydrates** the HTML in place.

   There is no DOM replacement, so the early pre-rendered paint remains the LCP.
4. nginx: `try_files $uri $uri.html /index.html` plus `absolute_redirect off`.

The directory layout (`software/index.html`) was rejected because nginx answered with a 301 redirect to `:3000/software/`.

`react-dom/server` (58 KB gzip) is a separate chunk. It is loaded only in capture mode, never by visitors.

## Results (local, same server and data, A = current, B = pre-rendered)

Applied throttling (`--throttling-method=devtools`, mobile):

| Page | A: FCP / LCP / perf | B: FCP / LCP / perf |
|---|---|---|
| /software | 4.1–4.5 s / 5.3–5.9 s / 67–71 | 2.9–3.4 s / 3.0–3.8 s / 67–89 |
| ERP product | 4.8–5.2 s / 6.5–6.8 s / 63–64 | 2.7–3.0 s / 2.9–3.0 s / 83–87 |
| TPA product | 4.6–4.9 s / 6.0–6.3 s / 61–65 | 3.0 s / 3.0–3.1 s / 81–86 |

Simulated throttling (Lighthouse default):
- FCP roughly halves (1.8–2.3 s → 0.9–1.1 s).
- Simulated LCP barely moves (≈4.2–4.5 s), although the *observed* LCP equals FCP.

Lantern (the simulator) charges every byte requested before that paint against 1.6 Mbps: about 500–770 KB, including 8 font files, the JS bundle and card images. Reducing those bytes is the next lever for this score.

## Compatibility checks

- **Hydration:** 24/24. All 8 pages × desktop, mobile, mobile dark hydrate in place (same `h1`/`img` nodes, no mismatch fallback, no console errors). Results: `hydration.json`.
- **Full browser suite on the pre-rendered build:** 144/144 route checks, 45/45 internal links, 41/41 interactions.
- **Strapi freshness** (`check-freshness.mjs`, responses altered only in the test browser):
  - Title edited in Strapi after the build: live text replaces the snapshot. ✅
  - Product unpublished after the build: "النظام غير موجود" is shown. ✅
  - CMS unreachable: same error page as the current site (existing behavior, not introduced here). ✅
- **nginx (`nginx:alpine`, project config):** all pre-rendered URLs 200 with no redirects; unknown slugs fall back to the app; `/design-lab` still 404.

## Constraints if adopted

- The build needs headless Chrome and a reachable CMS (read-only).
- Snapshots go stale when content changes. Visitors still see live data after hydration, but the first paint, title and description are from build time. Rebuild on publish, e.g. a Strapi webhook triggering the web build, or a scheduled rebuild.
- A newly published product has no snapshot until the next build. It is served by the normal app meanwhile, so nothing breaks.
- The hydration-safe rules must be kept: no browser-only values (`window`, `localStorage`, dates) in the first render; client-only data goes in effects (as ThemeToggle and the navigation links already do).

## Recommendation

Adopt for the software pages after review:
1. Wire `prerender.mjs` into the production build (Docker stage with Chromium, CMS URL as a build argument).
2. Add a rebuild trigger on publish.
3. Then, separately, reduce early bytes (font weights/subsets, lazy card images) to improve the simulated score.

Extending to other pages should follow the same checks.

## Reproduce

```
cd apps/web && VITE_STRAPI_URL=http://127.0.0.1:8099/cms-preview VITE_CDN_URL=http://127.0.0.1:8099/cms-preview \
  pnpm exec vite build --outDir ../../.prerender-exp/control --emptyOutDir
node scripts/prerender/serve.mjs api 8099                                  # read-only proxy to local Strapi
node scripts/prerender/serve.mjs static .prerender-exp/control 8097
PLAYWRIGHT_MODULE=… node scripts/prerender/prerender.mjs .prerender-exp/control .prerender-exp/prerendered http://127.0.0.1:8097 http://127.0.0.1:8099/cms-preview
node scripts/prerender/serve.mjs static .prerender-exp/prerendered 8098
PLAYWRIGHT_MODULE=… node scripts/prerender/check-hydration.mjs http://127.0.0.1:8098 .prerender-exp/hydration.json
PLAYWRIGHT_MODULE=… node scripts/prerender/check-freshness.mjs http://127.0.0.1:8098
```
