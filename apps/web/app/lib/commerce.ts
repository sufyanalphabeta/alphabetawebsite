/**
 * AlfaBeta Commerce — external platform integration points.
 *
 * The corporate website only markets the platform. Merchant onboarding, store
 * creation, theme selection, subscriptions and app provisioning all live inside
 * the independent AlfaBeta Commerce project and are never implemented here.
 *
 * Configure at build time (Vite inlines VITE_* variables):
 *   VITE_COMMERCE_PUBLIC_URL  public marketing site of the platform, e.g. https://commerce.example.ly
 *   VITE_COMMERCE_SIGNUP_URL  verified, working merchant sign-up page on that platform
 *
 * Leave a value empty until the matching page is live. With no sign-up URL the
 * "create your store" action falls back to an inquiry on the contact page, so
 * visitors are never sent to a broken or non-existent address.
 */

function readUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:") return url.toString();
    // Plain http is accepted for local previews only.
    if (url.protocol === "http:" && import.meta.env.DEV) return url.toString();
  } catch {
    // Malformed value: treat as not configured.
  }
  return undefined;
}

const env = import.meta.env;

export const COMMERCE_PUBLIC_URL = readUrl(env.VITE_COMMERCE_PUBLIC_URL ?? env.VITE_COMMERCE_URL);
export const COMMERCE_SIGNUP_URL = readUrl(env.VITE_COMMERCE_SIGNUP_URL);

/** Subject passed to the contact page when a visitor asks about the platform. */
export const COMMERCE_CONTACT_TOPIC = "commerce" as const;

export type CreateStoreAction =
  | { kind: "signup"; href: string; label: string; note: string }
  | { kind: "inquiry"; label: string; note: string };

/**
 * Decides what the "create your store" call to action does:
 * 1. A verified sign-up URL is configured: link to the platform's sign-up page.
 * 2./3. Otherwise (platform not public yet, or sign-up not ready): open an inquiry
 *    on the existing contact page with the Commerce topic preselected.
 */
export function getCreateStoreAction(): CreateStoreAction {
  if (COMMERCE_SIGNUP_URL) {
    return {
      kind: "signup",
      href: COMMERCE_SIGNUP_URL,
      label: "أنشئ متجرك",
      note: "يتم التسجيل وإعداد المتجر داخل منصة AlfaBeta Commerce.",
    };
  }
  return {
    kind: "inquiry",
    label: "استفسر عن منصة AlfaBeta Commerce",
    note: "التسجيل الذاتي للتجار غير متاح بعد. أرسل استفسارك وسيتواصل معك فريق ألفا بيتا.",
  };
}
