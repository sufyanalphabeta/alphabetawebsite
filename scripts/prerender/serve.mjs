// Local test servers for the pre-rendering experiment (never used in production).
//   node scripts/prerender/serve.mjs static <distDir> <port>
//     nginx-like: file → file.html → /index.html fallback, gzip for text
//   node scripts/prerender/serve.mjs api <port> [target=http://127.0.0.1:1337]
//     read-only CMS proxy on its own origin (like cms.alphabeta.com.ly), CORS for GET
import http from "node:http";
import { createReadStream, statSync } from "node:fs";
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
  const port = Number(a); const target = new URL(b ?? "http://127.0.0.1:1337");
  http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { "Access-Control-Allow-Origin": "*" }).end(); return; }
    const upstream = http.request({ host: target.hostname, port: target.port, path: req.url.replace(/^\/cms-preview/, ""), method: req.method,
      headers: { accept: req.headers.accept ?? "*/*", "accept-encoding": "identity" } }, (up) => {
      const type = up.headers["content-type"] ?? "application/octet-stream";
      const headers = { "Content-Type": type, "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" };
      if (/json|text|svg/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
        res.writeHead(up.statusCode ?? 502, { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
        up.pipe(createGzip()).pipe(res);
      } else { res.writeHead(up.statusCode ?? 502, headers); up.pipe(res); }
    });
    upstream.on("error", () => res.writeHead(502).end());
    upstream.end();
  }).listen(port, "127.0.0.1", () => console.log(`api proxy on ${port} -> ${target.origin}`));
} else {
  console.error("usage: serve.mjs static <dir> <port> | api <port> [target]"); process.exit(2);
}
