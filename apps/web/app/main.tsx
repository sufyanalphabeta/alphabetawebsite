import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "./styles.css";
import { StrictMode }      from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { RouterProvider }  from "@tanstack/react-router";
import { createRouter }    from "./router";

const router = createRouter();

const container = document.getElementById("root")!;
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);

declare global {
  interface Window { __PRERENDER_CAPTURE__?: boolean; __PRERENDER_HTML__?: string }
}

if (window.__PRERENDER_CAPTURE__) {
  // Build-time capture (scripts/prerender): produce React's own server markup
  // for the loaded route, so the client can later hydrate it exactly.
  void router.load().then(async () => {
    const { renderToString } = await import("react-dom/server");
    window.__PRERENDER_HTML__ = renderToString(app);
    createRoot(container).render(app);
  });
} else if (container.hasAttribute("data-prerendered")) {
  // Pre-rendered page (experiment): load the route's code and live CMS data,
  // then hydrate the existing HTML in place. No DOM replacement, so the early
  // pre-rendered paint stays the largest contentful paint. If live content no
  // longer matches the snapshot, React recovers with a client render.
  void router.load().finally(() => hydrateRoot(container, app, {
    onRecoverableError: (error) => console.warn("[prerender] hydration fell back to client render:", error),
  }));
} else {
  createRoot(container).render(app);
}
