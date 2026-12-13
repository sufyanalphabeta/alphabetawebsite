// Local test servers for the pre-rendering experiment (never used in production).
//   node scripts/prerender/serve.mjs static <distDir> <port>
//     nginx-like: file → file.html → /index.html fallback, gzip for text
//   node scripts/prerender/serve.mjs api <port> [target=http://127.0.0.1:1337]
//     read-only CMS proxy on its own origin (like cms.alphabeta.com.ly), CORS for GET,
//     with an optional change-simulation overlay (see below)
import http from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createGzip } from "node:zlib";

const [mode, a, b] = process.argv.slice(2);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain", ".xml": "application/xml",
};
const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };

if (mode === "static") {
  const root = resolve(a); const port = Number(b);
  http.createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    let file = join(root, path);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (!isFile(file)) file = isFile(`${file}.html`) ? `${file}.html` : join(root, "index.html"); // = nginx try_files $uri $uri.html /index.html
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const hashed = /\/assets\//.test(file.replace(/\\/g, "/"));
    const headers = { "Content-Type": type, "Cache-Control": hashed ? "public, max-age=31536000, immutable" : "no-cache" };
    if (/text|javascript|json|svg|xml/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
      res.writeHead(200, { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
      createReadStream(file).pipe(createGzip()).pipe(res);
    } else { res.writeHead(200, headers); createReadStream(file).pipe(res); }
  }).listen(port, "127.0.0.1", () => console.log(`static ${root} on ${port}`));
} else if (mode === "api") {
  // Optional test overlay (CMS_OVERLAY=<json file>, re-read on every request) that
  // simulates CMS changes without touching Strapi data:
  //   { "down": true }                                  every request → 503
  //   { "failPath": "download-items" }                  matching requests → 500
  //   { "unpublish": ["slug"] }                         product hidden as if unpublished
  //   { "editName": { "slug": "new name" } }            product name_ar changed
  //   { "add": { "slug": "new-slug", "name": "…", "from": "existing-slug" } }  new product (clone)
//   { "noIndex": ["slug"] }                           product SEO no_index = true
  const port = Number(a); const target = new URL(b ?? "http://127.0.0.1:1337");
  const readOverlay = () => { try { return process.env.CMS_OVERLAY ? JSON.parse(readFileSync(process.env.CMS_OVERLAY, "utf8")) : {}; } catch { return {}; } };
  const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" };
  http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, cors).end(); return; }
    const ov = readOverlay();
    let path = req.url.replace(/^\/cms-preview/, "");
    if (ov.down) { res.writeHead(503, cors).end(); return; }
    if (ov.failPath && new RegExp(ov.failPath).test(decodeURIComponent(path))) { res.writeHead(500, { ...cors, "Content-Type": "application/json" }).end('{"error":"overlay failure"}'); return; }
    const u = new URL(path, "http://x");
    const slugEq = u.searchParams.get("filters[slug][$eq]") ?? u.searchParams.get("filters[software_product][slug][$eq]");
    const isProducts = u.pathname === "/api/software-products";
    const touched = isProducts || (ov.add && slugEq === ov.add.slug);
    if (ov.add && slugEq === ov.add.slug) {
      for (const k of ["filters[slug][$eq]", "filters[software_product][slug][$eq]"]) if (u.searchParams.has(k)) u.searchParams.set(k, ov.add.from);
      path = u.pathname + u.search;
    }
    const upstream = http.request({ host: target.hostname, port: target.port, path, method: req.method,
      headers: { accept: req.headers.accept ?? "*/*", "accept-encoding": "identity" } }, (up) => {
      const type = up.headers["content-type"] ?? "application/octet-stream";
      const headers = { "Content-Type": type, ...cors };
      if (touched && /json/.test(type)) {
        const chunks = []; up.on("data", (c) => chunks.push(c)); up.on("end", () => {
          const json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (isProducts && Array.isArray(json.data)) {
            if (ov.add && slugEq === ov.add.slug) json.data = json.data.map((p) => ({ ...p, slug: ov.add.slug, name_ar: ov.add.name ?? p.name_ar }));
            else if (ov.add && !slugEq) {
              const src = json.data.find((p) => p.slug === ov.add.from);
              if (src) json.data.push({ ...src, id: 99999, documentId: "overlay-added", slug: ov.add.slug, name_ar: ov.add.name ?? src.name_ar });
            }
            json.data = json.data.filter((p) => !(ov.unpublish ?? []).includes(p.slug));
            json.data = json.data.map((p) => (ov.editName?.[p.slug] ? { ...p, name_ar: ov.editName[p.slug] } : p));
            json.data = json.data.map((p) => ((ov.noIndex ?? []).includes(p.slug) ? { ...p, seo: { ...(p.seo ?? {}), no_index: true } } : p));
            if (json.meta?.pagination) json.meta.pagination.total = json.data.length;
          }
          const body = JSON.stringify(json);
          if (/gzip/.test(req.headers["accept-encoding"] ?? "")) { res.writeHead(up.statusCode ?? 502, { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" }); const z = createGzip(); z.pipe(res); z.end(body); }
          else { res.writeHead(up.statusCode ?? 502, headers); res.end(body); }
        });
        return;
      }
      if (/json|text|svg/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
        res.writeHead(up.statusCode ?? 502, { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
        up.pipe(createGzip()).pipe(res);
      } else { res.writeHead(up.statusCode ?? 502, headers); up.pipe(res); }
    });
    upstream.on("error", () => res.writeHead(502, cors).end());
    upstream.end();
  }).listen(port, process.env.BIND ?? "127.0.0.1", () => console.log(`api proxy on ${process.env.BIND ?? "127.0.0.1"}:${port} -> ${target.origin}${process.env.CMS_OVERLAY ? " (overlay)" : ""}`));
} else {
  console.error("usage: serve.mjs static <dir> <port> | api <port> [target]"); process.exit(2);
}
