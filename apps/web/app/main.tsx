import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "./styles.css";
import { createRoot, hydrateRoot } from "react-dom/client";
import { RouterApp } from "./RouterApp";
import { createRouter }    from "./router";
import { beginCmsHydration, endCmsHydration } from "./lib/strapi";

const router = createRouter();

const container = document.getElementById("root")!;
const snapshotElement = document.getElementById("cms-snapshot");
const initialPath = window.location.pathname;

const app = <RouterApp router={router} />;

function refreshCms() {
  const timer = window.setTimeout(() => {
    if (window.location.pathname === initialPath) void router.invalidate().catch(() => {});
  }, 1000);
  return () => window.clearTimeout(timer);
}

if (container.hasAttribute("data-prerendered")) {
  // Replay the public CMS results used to render this exact HTML. Refresh
  // live data after React has attached to the existing DOM.
  let hasSnapshot = false;
  try {
    const snapshot: unknown = JSON.parse(snapshotElement?.textContent ?? "null");
    if (Array.isArray(snapshot) && snapshot.every((entry) => Array.isArray(entry) &&
      entry.length === 2 && typeof entry[0] === "string" && entry[0].startsWith("/api/"))) {
      beginCmsHydration(snapshot);
      hasSnapshot = true;
    }
  } catch {
    // An old or incomplete page can still render from live data.
  }
  snapshotElement?.remove();
  void router.load().then(() => {
    endCmsHydration();
    if (router.state.matches.some((match) => {
      const data = match.loaderData as { failed?: boolean; unavailable?: boolean } | undefined;
      return match.status === "error" || data?.failed || data?.unavailable;
    })) return;
    if (!hasSnapshot || router.state.matches.some((match) => match.status === "notFound" || match.globalNotFound)) {
      createRoot(container).render(app);
      return;
    }
    hydrateRoot(container, <RouterApp router={router} onHydrated={refreshCms} />, {
      onRecoverableError: (error) => console.warn("[prerender] hydration fell back to client render:", error),
    });
  }).catch(() => {
    endCmsHydration();
    // Keep the last generated page while the initial load is unavailable.
  });
} else {
  createRoot(container).render(app);
}
