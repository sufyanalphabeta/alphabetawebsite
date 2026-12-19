// Build-time renderer for pre-rendered pages (see scripts/prerender.mjs).
// Bundled with `vite build --ssr` into dist-ssr/, which is used only during the
// build and never shipped to the web server.
import { RouterApp } from "./RouterApp";
import { renderToString } from "react-dom/server";
import { createMemoryHistory } from "@tanstack/react-router";
import { createRouter } from "./router";
import { takeSsrSeo, type SeoOptions } from "./lib/seo";
import { takePrerenderFetches, takeRenderCmsReads, type PrerenderFetch } from "./lib/strapi";

export interface PrerenderResult {
  url: string;
  /** "ok" only when every matched route loaded without error or not-found. */
  status: "ok" | "not-found" | "error";
  error: string | null;
  html: string;
  seo: SeoOptions | null;
  fetches: PrerenderFetch[];
  cmsReads: [string, unknown][];
}

export async function render(url: string): Promise<PrerenderResult> {
  takePrerenderFetches();
  takeRenderCmsReads();
  takeSsrSeo();
  // isServer: false → identical element tree to the browser (React.Suspense
  // boundaries, no server-only branches), which is what hydrateRoot expects.
  const router = createRouter({ history: createMemoryHistory({ initialEntries: [url] }), isServer: false });
  await router.load();

  const matches = router.state.matches;
  const failed = matches.find((m) => m.status === "error");
  const missing = matches.find((m) => m.status === "notFound" || m.globalNotFound);
  const status: PrerenderResult["status"] = failed ? "error" : missing ? "not-found" : "ok";

  // The same element tree as app/main.tsx, so the browser can hydrate in place.
  const html = renderToString(<RouterApp router={router} />);

  return {
    url,
    status,
    error: failed ? String((failed.error as Error | undefined)?.message ?? failed.error) : null,
    html,
    seo: takeSsrSeo(),
    fetches: takePrerenderFetches(),
    cmsReads: takeRenderCmsReads(),
  };
}
