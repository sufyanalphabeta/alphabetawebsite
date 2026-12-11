import { createRouter as createTanStackRouter, type RouterHistory } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function createRouter(options: { history?: RouterHistory; isServer?: boolean } = {}) {
  return createTanStackRouter({
    routeTree,
    history:             options.history,
    // Build-time pre-rendering renders in "client" mode so its markup keeps the
    // same Suspense boundaries the browser hydrates (see app/prerender-entry.tsx).
    isServer:            options.isServer,
    defaultPreload:      "intent",
    defaultPreloadDelay: 50,
    scrollRestoration:   true,
  });
}

declare module "@tanstack/react-router" {
  interface Register { router: ReturnType<typeof createRouter> }
}
