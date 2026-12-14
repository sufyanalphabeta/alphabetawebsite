import { defineConfig, loadEnv, type Plugin } from "vite";
import react                  from "@vitejs/plugin-react";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import tailwindcss            from "@tailwindcss/vite";
import path                   from "path";

/** Vite plugin: intercepts Content-Type headers and ensures charset=utf-8
 *  is always appended to text/html responses. */
function htmlCharsetPlugin() {
  return {
    name: "html-charset",
    configureServer(server: { middlewares: { use: Function } }) {
      server.middlewares.use((_req: unknown, res: { setHeader: Function; getHeader: Function }, next: Function) => {
        const orig = res.setHeader.bind(res) as (name: string, value: string) => void;
        res.setHeader = (name: string, value: string) => {
          if (
            typeof name === "string" &&
            name.toLowerCase() === "content-type" &&
            typeof value === "string" &&
            value.startsWith("text/html") &&
            !value.includes("charset")
          ) {
            return orig(name, `${value}; charset=utf-8`);
          }
          return orig(name, value);
        };
        next();
      });
    },
  };
}

/** Build-time performance hints: connect early to the CMS origin and preload
 *  the two Arabic font files used above the fold, so text renders in its final
 *  face without a late swap (which caused layout shift on mobile). */
function criticalHintsPlugin(cmsUrl: string | undefined): Plugin {
  return {
    name: "critical-hints",
    apply: "build",
    transformIndexHtml(_html, ctx) {
      const tags: Array<{ tag: string; attrs: Record<string, string | boolean>; injectTo: "head-prepend" }> = [];
      try {
        const origin = cmsUrl ? new URL(cmsUrl).origin : null;
        if (origin) tags.push({ tag: "link", attrs: { rel: "preconnect", href: origin, crossorigin: true }, injectTo: "head-prepend" });
      } catch { /* relative or invalid CMS URL: nothing to preconnect */ }
      for (const fileName of Object.keys(ctx.bundle ?? {})) {
        if (/ibm-plex-sans-arabic-arabic-(400|700)-normal-[\w-]+\.woff2$/.test(fileName)) {
          tags.push({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${fileName}`, crossorigin: true }, injectTo: "head-prepend" });
        }
      }
      return tags;
    },
  };
}

const env = loadEnv(process.env.NODE_ENV === "production" ? "production" : "development", process.cwd(), "VITE_");

export default defineConfig({
  plugins: [
    TanStackRouterVite({
      autoCodeSplitting:  true,
      routesDirectory:    "./app/routes",
      generatedRouteTree: "./app/routeTree.gen.ts",
    }),
    react(),
    tailwindcss(),
    htmlCharsetPlugin(),
    criticalHintsPlugin(env.VITE_STRAPI_URL),
  ],
  resolve: {
    alias: { "~": path.resolve(__dirname, "app") },
  },
  build: {
    // Keep small font files on the same origin under the production CSP.
    assetsInlineLimit: (filePath) => /\.woff2?$/i.test(filePath) ? false : undefined,
    rollupOptions: {
      output: {
        // Route code-splitting otherwise emits one tiny chunk per icon, adding a
        // dozen extra round trips before a page can render on mobile networks.
        manualChunks: (id) => (id.includes("/lucide-react/") ? "icons" : undefined),
      },
    },
  },
  server: {
    port: 3000,
    // Local read-only preview bridge for the published Strapi API. Production
    // continues to use its configured VITE_STRAPI_URL directly.
    proxy: {
      "/cms-preview": {
        target: "https://cms.alphabeta.com.ly",
        changeOrigin: true,
        secure: true,
        rewrite: (requestPath) => requestPath.replace(/^\/cms-preview/, ""),
      },
    },
  },
  preview: {
    port: 8095,
    proxy: {
      "/cms-preview": {
        target: "http://127.0.0.1:1337",
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/cms-preview/, ""),
      },
    },
  },
});
