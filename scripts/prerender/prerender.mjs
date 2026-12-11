// Build-time pre-rendering experiment for the software pages.
//
//   node scripts/prerender/prerender.mjs <sourceDist> <outDist> <renderBaseUrl> <cmsApiBase>
//
// Renders each route of <sourceDist> (already served at <renderBaseUrl>) in
// headless Chrome, then writes <outDist>/<route>.html containing React server
// markup (renderToString) inside <div id="root" data-prerendered>, plus the page's
// <title> and meta description. At runtime the app replaces this HTML with a
// live render from Strapi (see app/main.tsx), so stale snapshots only affect
// the first paint. Snapshots must be regenerated when published content changes.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const [sourceDist, outDist, renderBase, cmsApi] = process.argv.slice(2);
if (!cmsApi) { console.error("usage: prerender.mjs <sourceDist> <outDist> <renderBaseUrl> <cmsApiBase>"); process.exit(2); }
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);

const products = await (await fetch(`${cmsApi}/api/software-products?fields[0]=slug&filters[publishedAt][$notNull]=true&pagination[pageSize]=100`)).json();
const routes = ["/software", ...products.data.map((p) => `/software/${p.slug}`)];

await rm(outDist, { recursive: true, force: true });
await cp(sourceDist, outDist, { recursive: true });
const template = await readFile(join(sourceDist, "index.html"), "utf8");
if (!template.includes('<div id="root"></div>')) throw new Error("index.html root container not found");

const escapeAttr = (v) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const escapeText = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", reducedMotion: "reduce" });
const report = [];
for (const route of routes) {
  const page = await context.newPage();
  // Navigation product links load at idle time on the client; keep the snapshot
  // equal to the client's first render (static fallback) so hydration matches.
  await page.route(/fields%5B2%5D=tagline_ar|fields\[2\]=tagline_ar/, (r) => r.abort());
  await page.addInitScript(() => { window.__PRERENDER_CAPTURE__ = true; });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const response = await page.goto(new URL(route, renderBase).toString(), { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForFunction(() => typeof window.__PRERENDER_HTML__ === "string", null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const snap = await page.evaluate(() => ({
    html: window.__PRERENDER_HTML__,
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
    notFound: /النظام غير موجود|حدث خطأ غير متوقع/.test(document.body.innerText),
  }));
  await page.close();
  if (response?.status() !== 200 || snap.notFound || errors.length) { report.push({ route, skipped: true, errors }); continue; }

  // Server markup from renderToString: effects (scroll reveal, theme) have not run.
  const body = snap.html;
  let html = template.replace('<div id="root"></div>', `<div id="root" data-prerendered="">${body}</div>`);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeText(snap.title)}</title>`);
  if (snap.description) html = html.replace("</title>", `</title>\n    <meta name="description" content="${escapeAttr(snap.description)}" />`);
  // Flat files (software.html, software/<slug>.html) served by nginx
  // `try_files $uri $uri.html /index.html`: no directory-slash redirects.
  const file = join(outDist, `${route.replace(/^\//, "")}.html`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
  report.push({ route, bytes: Buffer.byteLength(html), title: snap.title });
}
await browser.close();
await writeFile(join(outDist, "prerender-report.json"), JSON.stringify({ generatedAt: new Date().toISOString(), cmsApi, report }, null, 2));
console.log(JSON.stringify(report.map((r) => `${r.skipped ? "SKIP" : "ok  "} ${r.route} ${r.bytes ?? ""}`), null, 1));
