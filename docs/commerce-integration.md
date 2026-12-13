# AlfaBeta Commerce — integration points with the corporate website

The corporate website markets the platform only. Merchant onboarding, store creation, theme selection, subscriptions and mobile-app provisioning are owned by the independent AlfaBeta Commerce project. Nothing from them is implemented here, and no merchant data is stored in this repository's Strapi.

## Configuration (web build time)

| Variable (Vite) | Compose / `.env.production` | Purpose |
|---|---|---|
| `VITE_COMMERCE_PUBLIC_URL` | `COMMERCE_PUBLIC_URL` | Public site of the platform. Shows "زيارة موقع المنصة" links. |
| `VITE_COMMERCE_SIGNUP_URL` | `COMMERCE_SIGNUP_URL` | Working merchant sign-up page. Turns «أنشئ متجرك» into a direct link. |

Only `https://` values are accepted in production builds; invalid or empty values count as "not configured". `VITE_COMMERCE_URL` is still read as a legacy alias of the public URL. Changing a value requires rebuilding the web image.

## «أنشئ متجرك» behaviour (`app/lib/commerce.ts`)

1. `VITE_COMMERCE_SIGNUP_URL` set: button «أنشئ متجرك» links to that page.
2. Platform public but sign-up not ready (public URL only): button «استفسر عن منصة AlfaBeta Commerce» opens `/contact?topic=commerce`, plus a "visit platform" link.
3. Nothing configured (current state): the same inquiry, with no external link.

The inquiry uses the existing, tested contact form. Its submission subject is «استفسار عن منصة AlfaBeta Commerce».

Set the sign-up URL only after it has been opened and tested on the live platform.

## Current platform status (from the AlfaBeta Commerce repository's productization plan, 2026-12)

- Available: storefront and admin; products and categories with options/variants; configurable filters; theme presets; cash on delivery and manually reviewed bank transfers; customer accounts, wishlist, support tickets. Setup is currently assisted by the AlfaBeta team.
- Electronics reference activity: implemented, awaiting owner acceptance.
- Not started: Fashion pilot (P8), Store Setup Wizard (P9).
- Deferred: control plane / automated provisioning, plans and subscriptions, billing, domains, white-label mobile apps.

The `/commerce` page labels each item accordingly. Update `app/routes/commerce.tsx` when the roadmap changes. Subscription plans render automatically once entries are added to `COMMERCE_PLANS`. Never add invented prices.
