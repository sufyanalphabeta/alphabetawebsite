import { createContext, useContext } from "react";
import { useLocation } from "@tanstack/react-router";
import { getCollection, getSingle } from "./strapi";
import type { Page, SeoMeta, SiteSetting, StrapiImage } from "./types";

export interface EditorialLink {
  label_ar?: string;
  url?: string;
  open_new_tab?: boolean;
  children?: EditorialLink[];
}

export interface EditorialHero {
  heading_ar?: string;
  subheading_ar?: string;
  image?: StrapiImage | null;
  video_url?: string;
  cta_primary_label_ar?: string;
  cta_primary_url?: string;
  cta_secondary_label_ar?: string;
  cta_secondary_url?: string;
}

export interface EditorialBlock {
  id: number;
  __component: string;
  heading_ar?: string;
  subheading_ar?: string;
  body_ar?: unknown;
  button_label_ar?: string;
  button_url?: string;
  secondary_label_ar?: string;
  secondary_url?: string;
  features?: { id: number; title_ar?: string; body_ar?: string; image?: StrapiImage }[];
  stats?: { id: number; label_ar?: string; value?: string }[];
  logos?: StrapiImage[];
  items?: { id: number; quote_ar?: string; author_name?: string; author_title?: string; author_company?: string; author_photo?: StrapiImage }[];
  show_map?: boolean;
  background?: "light" | "dark" | "accent";
}

interface EditorialPage extends Page {
  page_type?: string;
  hero?: EditorialHero | null;
  content_zones?: EditorialBlock[];
  seo_meta?: SeoMeta | null;
}

interface HeaderContent {
  logo_override?: StrapiImage;
  cta_label_ar?: string;
  cta_url?: string;
  nav_items?: EditorialLink[];
}

interface FooterContent {
  columns?: { id: number; title_ar?: string; links?: EditorialLink[] }[];
  bottom_links?: EditorialLink[];
  copyright_ar?: string;
}

interface SeoDefaults {
  default_title_ar?: string;
  default_description_ar?: string;
  title_template?: string;
  robots?: "index" | "noindex";
  twitter_handle?: string;
  og_image?: StrapiImage;
}

async function fetchEditorial() {
  let unavailable = false;
  async function optional<T>(request: Promise<{ data: T }>): Promise<T | null> {
    try {
      return (await request).data;
    } catch {
      unavailable = true;
      return null;
    }
  }

  const [pages, setting, header, footer, seo] = await Promise.all([
    optional(getCollection<EditorialPage>("pages", {
      locale: "ar", status: "published", "sort[0]": "updatedAt:desc",
      "pagination[pageSize]": "50", "populate[hero][populate]": "*",
      "populate[seo_meta][populate]": "*",
      "populate[content_zones][on][sections.text-block][populate]": "*",
      "populate[content_zones][on][sections.cta-block][populate]": "*",
      "populate[content_zones][on][sections.stats-block][populate]": "*",
      "populate[content_zones][on][sections.features-grid][populate][features][populate]": "*",
      "populate[content_zones][on][sections.contact-form-block][populate]": "*",
      "populate[content_zones][on][sections.testimonials-block][populate][items][populate]": "*",
      "populate[content_zones][on][sections.partners-logos][populate]": "*",
    })),
    optional(getSingle<SiteSetting>("site-setting", { "populate[logo]": "true", "populate[logo_light]": "true", "populate[favicon]": "true", "populate[social_links]": "true" })),
    optional(getSingle<HeaderContent>("navigation-header", { "populate[logo_override]": "true", "populate[nav_items][populate]": "children" })),
    optional(getSingle<FooterContent>("navigation-footer", { "populate[columns][populate]": "links", "populate[bottom_links]": "true" })),
    optional(getSingle<SeoDefaults>("seo-default", { "populate[og_image]": "true" })),
  ]);
  return { pages: pages ?? [], setting, header, footer, seo, unavailable };
}

let buildEditorial: ReturnType<typeof fetchEditorial> | undefined;
export function loadEditorial() {
  if (!import.meta.env.SSR) return fetchEditorial();
  return buildEditorial ??= fetchEditorial();
}

export const EditorialContext = createContext<Awaited<ReturnType<typeof loadEditorial>> | null>(null);

export function useEditorial() {
  const context = useContext(EditorialContext);
  const pathname = useLocation({ select: (location) => location.pathname });
  const slug = pathname.replace(/^\/|\/$/g, "");
  const page = slug
    ? context?.pages.find((item) => item.slug === slug)
    : context?.pages.find((item) => item.page_type === "home" || item.slug === "home");
  return { ...context, page };
}

export function editorialHref(value: string | undefined): string | undefined {
  if (!value || /[\\\s]/.test(value)) return;
  try {
    const relative = value.startsWith("/") && !value.startsWith("//");
    const url = relative ? new URL(value, "https://editorial.invalid") : new URL(value);
    const path = decodeURIComponent(url.pathname);
    if (url.protocol === "https:" && !url.username && !url.password &&
      !path.startsWith("/software/")) return relative ? url.pathname + url.search + url.hash : url.href;
  } catch {
    return;
  }
}
