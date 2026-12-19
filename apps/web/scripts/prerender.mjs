// Pre-renders the corporate pages and published catalog routes into dist/.
//
//   node scripts/prerender.mjs            (after `vite build` and the SSR build)
//
// Environment:
//   PRERENDER_CMS_URL  CMS address used during the build only (e.g. an internal
//                      http://cms:1337). Defaults to VITE_STRAPI_URL. Never
//                      written to the browser bundle; checked below.
//   VITE_STRAPI_URL    Public CMS address (media URLs in the markup use it).
//   VITE_PUBLIC_URL    Public site origin, for canonical / og:url tags and the
//                      sitemap (non-https values fall back to the origin of
//                      public/sitemap.xml).
//   SITEMAP_EXCLUDE_SLUGS  comma list of published products to keep out of
//                      sitemap.xml (e.g. legacy duplicates awaiting cleanup).
//
// The build fails (exit 1) when the CMS cannot be reached or any page
// renders with an error, a not-found state or
// a failed CMS request: a partial set of pages is never written.
//
// Also rewrites dist/sitemap.xml: the fixed pages of public/sitemap.xml plus
// one entry per published product that is indexable (no SEO no_index, no
// canonical pointing elsewhere, not a test/demo slug, not excluded).
//
// Output: dist/software.html and dist/software/<slug>.html with
// <div id="root" data-prerendered>, served by nginx `try_files $uri $uri.html`.
// The browser hydrates them in place and reloads live CMS data (app/main.tsx),
// so a page edited after the build shows fresh content once data arrives, and
// an unpublished product shows the not-found page.
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(webRoot, "dist");
const ssrEntry = join(webRoot, "dist-ssr", "prerender-entry.js");
const reportFile = join(webRoot, "dist-ssr", "prerender-report.json");

const log = (msg) => console.log(`[prerender] ${msg}`);
function fail(msg) {
  console.error(`[prerender] FAILED: ${msg}`);
  console.error("[prerender] The build stops here so that incomplete pages are never published.");
  process.exit(1);
}

const trimSlash = (v) => (v ?? "").trim().replace(/\/+$/, "");
const publicCms = trimSlash(process.env.VITE_STRAPI_URL);
const buildCms = trimSlash(process.env.PRERENDER_CMS_URL) || publicCms;
const publicSite = trimSlash(process.env.VITE_PUBLIC_URL);
if (!buildCms) fail("no CMS address: set PRERENDER_CMS_URL or VITE_STRAPI_URL");
if (!publicCms) fail("VITE_STRAPI_URL is not set: media URLs in the pages would be wrong");
process.env.PRERENDER_CMS_URL = buildCms; // read by app/lib/strapi.ts in the server bundle

// ── 1. Published product list ────────────────────────────────────────────────
async function fetchJson(url, attempts = 3) {
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      lastError = error;
      if (i < attempts) await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
  throw lastError;
}

async function readSlugs(endpoint, query) {
  const entries = [];
  const slugs = new Set();
  for (let page = 1; ; page++) {
    const url = `${buildCms}/api/${endpoint}?fields[0]=slug&${query}`
      + `&sort[0]=slug:asc&pagination[page]=${page}&pagination[pageSize]=100`;
    let body;
    try {
      body = await fetchJson(url);
    } catch (error) {
      fail(`cannot read ${endpoint} from the CMS (${error.message}).`);
    }
    const pageCount = body?.meta?.pagination?.pageCount;
    if (!Array.isArray(body?.data) || !Number.isSafeInteger(pageCount) || pageCount < 0 ||
      body.data.some((entry) => typeof entry?.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(entry.slug))) {
      fail(`invalid paginated slug response for ${endpoint}`);
    }
    for (const { slug } of body.data) {
      const key = slug.toLowerCase();
      if (slugs.has(key)) fail(`duplicate slug in ${endpoint}: ${slug}`);
      slugs.add(key);
    }
    entries.push(...body.data);
    if (page >= pageCount) return entries;
  }
}
const [products, supportCategories, downloadCategories] = await Promise.all([
  readSlugs("software-products", "fields[1]=name_ar&fields[2]=updatedAt&status=published"),
  readSlugs("support-categories", ""),
  readSlugs("download-categories", ""),
]);
if (products.some((product) => typeof product.name_ar !== "string" || !product.name_ar.trim())) {
  fail("the CMS returned a product without a name");
}
log(`${products.length} published products: ${products.map((p) => p.slug).join(", ")}`);

// ── 2. Render ────────────────────────────────────────────────────────────────
const { render } = await import(pathToFileURL(ssrEntry).href).catch((error) => fail(`cannot load ${ssrEntry}: ${error.message}`));
const template = await readFile(join(distDir, "index.html"), "utf8");
if (!template.includes('<div id="root"></div>')) fail("dist/index.html has no empty #root container");
if (!/<title>[\s\S]*?<\/title>/.test(template)) fail("dist/index.html has no <title>");

const escAttr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escText = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function headTags(route, seo) {
  // Marked data-seo-managed so the client-side useSeo() updates or replaces them.
  const m = 'data-seo-managed="true"';
  const rawCanonical = seo.canonical ?? route;
  const canonical = rawCanonical.startsWith("/") ? (publicSite ? `${publicSite}${rawCanonical}` : rawCanonical) : rawCanonical;
  const meta = (attr, key, value) => (value ? `<meta ${attr}="${key}" content="${escAttr(value)}" ${m} />` : "");
  return [
    meta("name", "description", seo.description),
    meta("name", "robots", seo.noIndex ? "noindex, nofollow" : null),
    meta("property", "og:title", seo.ogTitle ?? seo.title),
    meta("property", "og:description", seo.ogDescription ?? seo.description),
    meta("property", "og:type", seo.ogType ?? "website"),
    meta("property", "og:image", seo.ogImage),
    meta("property", "og:url", canonical),
    meta("name", "twitter:card", seo.twitterCard ?? "summary_large_image"),
    meta("name", "twitter:site", seo.twitterHandle),
    meta("name", "twitter:title", seo.ogTitle ?? seo.title),
    meta("name", "twitter:description", seo.ogDescription ?? seo.description),
    meta("name", "twitter:image", seo.ogImage),
    canonical ? `<link rel="canonical" href="${escAttr(canonical)}" ${m} />` : "",
    seo.jsonLd ? `<script type="application/ld+json" ${m}>${JSON.stringify(seo.jsonLd).replace(/</g, "\\u003c")}</script>` : "",
  ].filter(Boolean).join("\n    ");
}

const staticSitemap = await readFile(join(webRoot, "public", "sitemap.xml"), "utf8");
const staticLocs = [...staticSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (staticLocs.length === 0) fail("public/sitemap.xml has no <loc> entries");
const staticOrigin = new URL(staticLocs[0]).origin;
const siteOrigin = /^https:\/\//.test(publicSite) ? new URL(publicSite).origin : staticOrigin;
function hasOwnCanonical(canonical, route) {
  if (!canonical) return true;
  try {
    return new URL(canonical, siteOrigin).href === new URL(route, siteOrigin).href;
  } catch {
    return false;
  }
}
const fixedPaths = staticLocs.map((loc) => new URL(loc).pathname).filter((route) => !route.startsWith("/software/"));
const routes = [
  ...fixedPaths.map((route) => ({ route })),
  ...products.map((p) => ({ route: `/software/${p.slug}`, expect: p.name_ar, product: p })),
  ...supportCategories.map(({ slug }) => ({ route: `/support/category/${slug}` })),
  ...downloadCategories.map(({ slug }) => ({ route: `/downloads/category/${slug}` })),
];
const sitemapProducts = [];
const sitemapSkipped = [];
const excludedPaths = new Set();
// Slugs keep their original case in URLs (e.g. ALrakiza); exclusions and the
// test/demo filter compare case-insensitively so no variant slips through.
const excludeSlugs = new Set((process.env.SITEMAP_EXCLUDE_SLUGS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean));
const TEST_SLUG = /(^|-)(test|testing|demo|sample|dummy|tmp|temp|draft|copy)(-|$)/i;
const pages = [];
const report = [];
for (const { route, expect, product } of routes) {
  let result;
  try {
    result = await render(route);
  } catch (error) {
    fail(`${route}: render threw ${error.stack ?? error.message}`);
  }
  const failedFetches = result.fetches.filter((f) => f.error);
  if (result.status !== "ok") fail(`${route}: route state "${result.status}"${result.error ? ` (${result.error})` : ""}`);
  if (failedFetches.length) fail(`${route}: CMS request failed: ${failedFetches.map((f) => `${f.path} → ${f.error}`).join("; ")}`);
  if (!result.seo?.title) fail(`${route}: page did not set its SEO title`);
  if (result.seo.noIndex || !hasOwnCanonical(result.seo.canonical, route)) excludedPaths.add(route);
  if (!/<h1[\s>]/.test(result.html)) fail(`${route}: rendered markup has no <h1>`);
  if (expect && !result.html.includes(escText(expect))) fail(`${route}: product name "${expect}" missing from markup`);

  const cmsSnapshot = JSON.stringify(result.cmsReads).replace(/</g, "\\u003c");
  let html = template.replace('<div id="root"></div>', () =>
    `<div id="root" data-prerendered="">${result.html}</div><script type="application/json" id="cms-snapshot">${cmsSnapshot}</script>`);
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escText(result.seo.title)}</title>\n    ${headTags(route, result.seo)}`);
  pages.push({ route, file: join(distDir, route === "/" ? "home.html" : `${route.slice(1)}.html`), html });
  report.push({ route, bytes: Buffer.byteLength(html), title: result.seo.title, cmsRequests: result.fetches.length });
  if (product) {
    const canonical = result.seo.canonical;
    const reason = result.seo.noIndex ? "SEO no_index"
      : !hasOwnCanonical(canonical, route) ? `canonical points to ${canonical}`
      : excludeSlugs.has(product.slug.toLowerCase()) ? "SITEMAP_EXCLUDE_SLUGS"
      : TEST_SLUG.test(product.slug) ? "test/demo slug" : null;
    if (reason) sitemapSkipped.push({ slug: product.slug, reason });
    else sitemapProducts.push({ route, lastmod: /^\d{4}-\d{2}-\d{2}/.test(product.updatedAt ?? "") ? product.updatedAt.slice(0, 10) : null });
  }
  log(`ok ${route} (${Buffer.byteLength(html)} bytes, ${result.fetches.length} CMS requests)`);
}

// ── 3. Sitemap (fixed pages from public/sitemap.xml + indexable products) ────
const escXml = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const urlEntry = (path, lastmod) => `  <url><loc>${escXml(siteOrigin + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
const softwareIndex = fixedPaths.indexOf("/software");
if (softwareIndex < 0) fail("public/sitemap.xml must list /software");
const entries = fixedPaths.flatMap((path, index) => [
  ...(excludedPaths.has(path) ? [] : [urlEntry(path)]),
  ...(index === softwareIndex ? sitemapProducts.map((product) => urlEntry(product.route, product.lastmod)) : []),
]);
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
if (new Set(entries).size !== entries.length) fail("sitemap would contain duplicate URLs");
log(`sitemap: ${fixedPaths.length} fixed pages + ${sitemapProducts.length} products on ${siteOrigin}`
  + (sitemapSkipped.length ? `; left out: ${sitemapSkipped.map((s) => `${s.slug} (${s.reason})`).join(", ")}` : ""));

// ── 4. Write (only after every page rendered) ────────────────────────────────
await rm(join(distDir, "software"), { recursive: true, force: true });
await rm(join(distDir, "software.html"), { force: true });
await rm(join(distDir, "support", "category"), { recursive: true, force: true });
await rm(join(distDir, "downloads", "category"), { recursive: true, force: true });
for (const page of pages) {
  await mkdir(dirname(page.file), { recursive: true });
  await writeFile(`${page.file}.tmp`, page.html);
  await rename(`${page.file}.tmp`, page.file);
}

await writeFile(join(distDir, "sitemap.xml.tmp"), sitemapXml);
await rename(join(distDir, "sitemap.xml.tmp"), join(distDir, "sitemap.xml"));

// ── 5. Leak check over everything that will be served ────────────────────────
const forbidden = new Set(["PRERENDER_CMS_URL", "REBUILD_WEBHOOK_SECRET", "dist-ssr"]);
if (buildCms !== publicCms) forbidden.add(buildCms);
for (const name of ["REBUILD_WEBHOOK_SECRET", "STRAPI_API_TOKEN", "SMTP_PASS", "ADMIN_JWT_SECRET", "JWT_SECRET", "API_TOKEN_SALT", "APP_KEYS", "DATABASE_PASSWORD"]) {
  const value = process.env[name];
  if (value && value.length >= 8) forbidden.add(value);
}
async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(html|js|mjs|css|json|txt|xml|map|webmanifest)$/.test(entry.name)) yield full;
  }
}
for await (const file of walk(distDir)) {
  const text = await readFile(file, "utf8");
  for (const needle of forbidden) {
    if (text.includes(needle)) fail(`leak check: ${relative(webRoot, file)} contains a build-only value (${needle === buildCms ? "the internal CMS address" : needle.length > 24 ? "a secret value" : needle})`);
  }
}

await writeFile(reportFile, JSON.stringify({ generatedAt: new Date().toISOString(), products: products.length, pages: report, sitemap: { origin: siteOrigin, products: sitemapProducts, skipped: sitemapSkipped } }, null, 2));
log(`done: ${pages.length} pages written, leak check passed (${forbidden.size} build-only values checked)`);
