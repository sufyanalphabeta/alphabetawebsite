import { useEffect, useState } from "react";
import { getCollection } from "~/lib/strapi";

export interface ProductNavLink { label: string; to: string; description?: string }

interface NavProduct { slug: string; name_ar: string; tagline_ar?: string | null }

let cache: Promise<ProductNavLink[] | null> | null = null;
let refreshedAt = 0;

function loadProductLinks(): Promise<ProductNavLink[] | null> {
  if (cache && Date.now() - refreshedAt < 60_000) return cache;
  refreshedAt = Date.now();
  cache = (async () => {
    const products: NavProduct[] = [];
    for (let page = 1, pageCount = 1; page <= pageCount; page++) {
      const result = await getCollection<NavProduct>("software-products", {
        "fields[0]": "slug", "fields[1]": "name_ar", "fields[2]": "tagline_ar",
        "sort[0]": "sort_order:asc", "sort[1]": "slug:asc", status: "published",
        "pagination[pageSize]": "100", "pagination[page]": String(page),
      });
      pageCount = result.meta?.pagination?.pageCount ?? 1;
      products.push(...result.data);
    }
    return products.map((product) => ({
      label: product.name_ar,
      to: `/software/${product.slug}`,
      description: product.tagline_ar ?? undefined,
    }));
  })().catch(() => { cache = null; return null; });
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
    const run = () => { void loadProductLinks().then((result) => { if (active && result !== null) setLinks(result); }); };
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

  return links ?? [];
}
