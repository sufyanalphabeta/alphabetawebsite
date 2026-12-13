# Direction 06 — P0 Audit

- Repository: `D:\alphabetawebsite`
- Local branch: `redesign/direction-06`
- Frontend: React 19, Vite 6, TanStack Router, Tailwind CSS 4
- Package manager: pnpm workspace
- CMS: Strapi remains the source for published products, services, industries, media, SEO, company and contact data.
- Local preview may read public published CMS content only. No production credentials or write operations are used.
- Existing product and page URLs remain unchanged.

## Design observations

The Sentrion reference uses a compact information bar, restrained corporate navigation, a bright grid-led hero, dark operational surfaces, strong typography, and deliberate light/dark transitions. Direction 06 adapts that rhythm to AlfaBeta without copying its assets or identity.

## Constraints and risks

- Product imagery is incomplete in the CMS; missing media is represented by labelled neutral placeholders, never fake dashboards.
- Customer logos are not shown because no approved customer dataset was found in the current frontend contract.
- AlfaBeta Commerce is linked externally only when `VITE_COMMERCE_URL` is configured; otherwise calls to action route to contact.
- The attached specification mentions Next.js, but the existing application is Vite/TanStack Router. The implementation preserves the actual stack.
- No Strapi schema, published content, database, Docker, NGINX, DNS, or production infrastructure is changed.

## Phase gate

P0 and P1 cover the design system, shared header/footer, and homepage. Product detail and remaining page redesign work belongs to P2+ and is intentionally deferred until visual approval.
