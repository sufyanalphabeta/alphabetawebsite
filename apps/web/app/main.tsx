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

if (container.hasAttribute("data-prerendered")) {
  // Pre-rendered page (built by scripts/prerender.mjs): load the route's code
  // and live CMS data, then hydrate the existing HTML in place. No DOM replacement, so the early
  // pre-rendered paint stays the largest contentful paint. If live content no
  // longer matches the snapshot, React recovers with a client render.
  void router.load().then(() => {
    if (router.state.matches.some((match) => {
      const data = match.loaderData as { failed?: boolean; unavailable?: boolean } | undefined;
      return match.status === "error" || data?.failed || data?.unavailable;
    })) return;
    if (router.state.matches.some((match) => match.status === "notFound" || match.globalNotFound)) {
      createRoot(container).render(app);
      return;
    }
    hydrateRoot(container, app, {
      onRecoverableError: (error) => console.warn("[prerender] hydration fell back to client render:", error),
    });
  }).catch(() => {
    // Keep the last generated page while the initial load is unavailable.
  });
} else {
  createRoot(container).render(app);
}
