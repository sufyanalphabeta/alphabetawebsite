# Direction 06 — Progress

## Current phase

Site-wide visual consistency rollout on `redesign/direction-06` (local preview).

## Implemented

- Semantic visual tokens, Arabic-first typography, containers, buttons, surfaces, borders, shadows, and motion rules.
- Top information bar, responsive header, desktop software mega menu, mobile navigation, skip link, and corporate footer.
- Complete homepage: hero, company introduction, interactive software showcase, featured products, services, industries, Why AlfaBeta, delivery process, Commerce, FAQ, and contact CTA.
- Dynamic published Strapi collections with existing URLs and media, plus adaptive labelled placeholders where media is absent.
- Keyboard behavior for the mega menu and product tabs, focus states, and reduced-motion handling.

## Guardrails

- Strapi content, schema, and production data remain untouched.
- No push, merge, or deployment has been performed.

## Verification

P1 visual implementation and the P1 handoff are complete.

- `pnpm typecheck`: passed.
- `pnpm --filter @alphabeta/web build`: passed.
- `pnpm --filter @alphabeta/cms build`: passed.
- Local homepage: HTTP 200.
- Strapi admin: HTTP 200.
- QA at 1440px and 390px: passed with 12 homepage sections, correct Arabic `lang/dir`, no horizontal overflow, and working mega/mobile navigation.
- Desktop screenshot: `screenshots/direction-06-home-desktop.png`.
- Mobile screenshot: `screenshots/direction-06-home-mobile.png`.
- External Google Fonts requests were replaced by bundled IBM Plex Sans Arabic and Space Grotesk packages.
- The earlier duplicate React key issue was fixed by keying console product entries by both label and index.
- The P1 hero no longer presents a fake application dashboard; it now uses a CMS-derived product ecosystem map.

## Site-wide visual consistency pass

- Replaced the legacy mesh hero on `/software` and `/software/$slug` with the shared AlfaBeta page-hero system; product imagery remains CMS-driven and appears only when a real CMS image exists.
- Unified default cards and dark hero/CTA surfaces with the brand tokens, and restyled demo/quote forms with the shared fields, buttons, and surfaces.
- The shared `PageHero` keeps the remaining internal routes on the same typography, surfaces, and accent treatment; the approved homepage composition was not changed.
- Verified 15 public routes at 390px with no horizontal overflow; checked the software mobile menu, service need-selector link, and request-form dark mode.
- Web build and TypeScript checks pass. The local Strapi API at `localhost:1337` refused connections during this pass, so CMS-backed route content could not be visually checked; no CMS connection was started or modified.

## Remaining for P1 handoff

- Some CMS product screenshots are not available and remain clearly labelled neutral placeholders.
- No approved customer or partner dataset is displayed in the homepage.
- English `/en` is not implemented by the existing route structure; Arabic RTL remains the active experience.

## Design Lab — published product visual seed

- Read-only inspection of `https://alphabeta.com.ly/software` on 2026-11-30 identified 12 published products across restaurant, trade/warehouse, healthcare/insurance, construction, archive, workforce, and enterprise operations.
- Added a local-only Design Lab seed gallery using the published product titles and excerpts; it does not write to Strapi or replace site content.
- Downloaded 12 Pexels photos as local `Candidate` references, with source, creator, dimensions, and license details retained in `apps/web/public/design-assets/industry-photography/ASSET-LICENSES.txt`.
- Candidate photos are explicitly labelled as reference imagery, not AlfaBeta product screenshots or approved production assets.
- TypeScript, web build, and diff checks pass. Browser check loaded all 12 assets, verified activity filtering and light/dark previews, and confirmed the production route redirects to `/`.
- Next: review the candidate visuals, then replace any unsuitable stock reference with approved custom imagery before production integration.

## Design Lab — activity-led previews and honest asset states

- Added selectable product/story previews with activity filters, three responsive photo compositions, light/dark backgrounds, local candidate photos, and visible Pexels source, creator, dimensions, and license details.
- Removed the fabricated POS drawing and dashboard-like device placeholder; reusable screenshot frames now request authentic screenshots, and hardware previews request real product photography.
- Added light/dark abstract glass-surface studies, an approved-logo light sweep, editable data-path labels, and configurable workflow steps. These remain preview concepts, not approved 3D assets.
- Consolidated the Design Lab icon examples on Lucide. Glass and metallic object inventories remain marked Missing — custom generation required.
- Browser verification: all 12 local candidate photos loaded; activity/layout/background controls and workflow tabs responded; no horizontal overflow at 360, 390, 430, or 1440px.
- `pnpm --filter @alphabeta/web typecheck` and web build pass. The lint script cannot run because `eslint` is not installed or declared in the web package.
- No homepage, CMS/Strapi data, or production page was changed in this Design Lab pass.

## Local CMS seed preview

- Started Strapi against the loopback `alphabeta_dev` database. Bootstrap completed and reported the seed ready; the existing API token was kept.
- `/software` renders seven CMS-backed products and category filters; `/software/rakiza-erp-system` resolves its dynamic details. `/services` renders seven services and the need-selector preview.
- Fixed the product grid's narrow-screen intrinsic-width overflow; verified no horizontal overflow at 360, 390, 430, and 1440px. The mobile navigation opens.
- Seed content is local preview data only. It includes claims such as “15,000+ users” and a success story that have not been independently verified; audit before any production use.
- Strapi responds on `localhost:1337`; startup reported a missing `prismjs` optimize dependency and a deprecated upload `sizeLimit` option, but the site and admin respond successfully.
- No production database, push, merge, or deployment was used.

## Software pages — glass product-art preview

- Imported 20 user-supplied transparent product illustrations into the local Design Lab as `Candidate` assets, with a light/dark transparency preview and source-file references. The individual export `11.svg` is missing from the supplied set and is called out rather than fabricated.
- Created optimized WebP preview copies in `apps/web/public/design-assets/glass-technology/products/`; the numbered SVG source files remain unchanged. Embedded collection labels were excluded from the display copies and retained as accessible metadata in the catalog.
- Redesigned `/software` with a product-illustration hero, preserved category filtering and product links, and added matching artwork to the seven local seed product cards.
- Added mapped illustration fallbacks to product detail heroes only when Strapi has no main image. Candidate artwork is explicitly labelled as conceptual, not an actual system screenshot; existing CMS images and content remain authoritative.
- Constrained the existing product resources columns at narrow widths after the 360px detail-page check exposed intrinsic-width overflow.
- Verified at 360px, 390px, 430px, and 1440px: the logo, hero title, contact CTA, and artwork stay within the viewport; all seven listing illustrations load; insurance filtering returns two products; the mobile menu and desktop software menu open; and product detail artwork plus existing demo/quote links resolve without horizontal overflow.
- Verified all 20 Design Lab illustrations load, the light/dark preview toggle works, and the missing individual clinic illustration is clearly recorded. The selected product detail remains labelled as conceptual art.
- Web typecheck and build pass. No Strapi data, homepage, deployment, or remote repository was changed.

## Product detail visual system — all current software products

- Applied the Rakiza ERP pilot treatment to every current software product with a mapped glass illustration: when no real `main_image` exists, keep the hero text-led with its product logo and demo/quote actions, and place the illustration as a low-opacity background in “عن النظام”, with a visible note that it is conceptual art and not a real interface screenshot.
- The current local catalog contains seven products; none has a real main image, and its seeded SVG gallery placeholders are filtered out. No interface mockups were invented. If a real main image is added later, it remains in the hero and the background illustration is omitted.
- Browser-checked all seven products: every mapped illustration loads, with no horizontal overflow at 360px and 390px; overflow was also checked at 1440px. Verified dark mode on the pilot and TPA pages. The generic rule is scoped to the existing artwork map; unrelated detail pages remain unchanged.
- No Strapi data, homepage, deployment, or remote repository was changed.

## RC3 (2026-12-11)

RC2 completed, AlfaBeta Commerce page added, full regression and Lighthouse rerun. See `docs/redesign/rc3-handover.md`.
