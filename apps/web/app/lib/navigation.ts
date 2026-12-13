import { useEffect, useState } from "react";
import { getCollection } from "~/lib/strapi";

export interface ProductNavLink { label: string; to: string; description?: string }

/**
 * Shown until the published product list arrives from Strapi (or if the CMS is
 * unreachable). Strapi remains the source of truth: once loaded, the menu lists
 * exactly the published products in their CMS sort order.
 */
export const FALLBACK_PRODUCT_LINKS: ProductNavLink[] = [
  { label: "الركيزة للتجارة والمخازن", to: "/software/rakiza-erp-system", description: "المبيعات والمشتريات والمخزون" },
  { label: "الركيزة للمطاعم", to: "/software/rakiza-restaurant-system", description: "منتج مستقل للمطاعم والمقاهي" },
  { label: "ألفا كير للتأمين", to: "/software/alpha-care-insurance-system", description: "إدارة التأمين" },
  { label: "المطالبات الطبية", to: "/software/tpa-medical-claims-system", description: "إدارة المطالبات الطبية" },
  { label: "مشاريع الركيزة", to: "/software/rakiza-projects-system", description: "إدارة المشاريع" },
  { label: "أرشيف الركيزة", to: "/software/rakiza-archive-system", description: "الأرشفة الإلكترونية" },
  { label: "الحضور والقوى العاملة", to: "/software/attendance-workforce-system", description: "إدارة الحضور والقوى العاملة" },
];

interface NavProduct { slug: string; name_ar: string; tagline_ar?: string | null }

let cache: Promise<ProductNavLink[] | null> | null = null;

function loadProductLinks(): Promise<ProductNavLink[] | null> {
  cache ??= getCollection<NavProduct>("software-products", {
    "fields[0]": "slug", "fields[1]": "name_ar", "fields[2]": "tagline_ar",
    "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true",
    "pagination[pageSize]": "50",
  })
    .then(({ data }) => data.length === 0 ? null : data.map((product) => ({
      label: product.name_ar,
      to: `/software/${product.slug}`,
      description: product.tagline_ar ?? undefined,
    })))
    .catch(() => { cache = null; return null; });
  return cache;
}

/**
 * Published products for navigation. The request is deferred until the browser
 * is idle (or `eager` becomes true, e.g. when a menu opens) so it never
 * competes with the page's own content.
 */
export function useProductNavLinks(eager = false): ProductNavLink[] {
  const [links, setLinks] = useState<ProductNavLink[] | null>(null);

  useEffect(() => {
    let active = true;
    const run = () => { void loadProductLinks().then((result) => { if (active && result) setLinks(result); }); };
    if (eager) { run(); return () => { active = false; }; }
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(run, { timeout: 4000 })
      : window.setTimeout(run, 2500);
    return () => {
      active = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle as number);
      else window.clearTimeout(idle as number);
    };
  }, [eager]);

  return links ?? FALLBACK_PRODUCT_LINKS;
}
