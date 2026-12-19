// P8-CLEAN browser check of the website with an empty CMS catalog.
//
// Usage (from the repository root):
//   PLAYWRIGHT_MODULE=<path to playwright/index.mjs> P8_BASE_URL=http://127.0.0.1:3998 \
//     node scripts/p8-clean-browser.mjs
//
// Every non-GET request is answered locally, so no CMS record is created.
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const base = process.env.P8_BASE_URL || "http://127.0.0.1:3998";
const outDir = process.env.P8_OUT_DIR || "screenshots/p8-clean/empty";
const executablePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ROUTES = ["/", "/software", "/services", "/industries", "/about", "/partners", "/clients", "/contact",
  "/success-stories", "/testimonials", "/faq", "/downloads", "/support", "/commerce", "/request-demo", "/request-quote"];
const VIEWS = [
  { name: "desktop", width: 1440, height: 900, theme: "light" },
  { name: "mobile", width: 390, height: 844, theme: "light" },
  { name: "dark", width: 1440, height: 900, theme: "dark", only: ["/", "/software", "/contact"] },
];
const ERROR_VIEW = /تعذّر تحميل المحتوى|حدث خطأ غير متوقع|النظام غير موجود/;
const LEGACY = /posflow|rakiza|الركيزة|design-assets|30,114|48,250/i;
const EMPTY_SINGLE = /^\/api\/(?:company-profile|site-setting|seo-default|navigation-header|navigation-footer)$/;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath });
const results = [];
for (const view of VIEWS) {
  const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, locale: "ar" });
  await context.addInitScript((theme) => localStorage.setItem("ab-theme", theme), view.theme);
  for (const route of view.only ?? ROUTES) {
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    // Chrome logs every 4xx response as a console error without its URL; responses are checked below instead.
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) problems.push(`console: ${message.text()}`);
    });
    // An empty single type answers 404 NotFoundError; the site treats that as valid empty content.
    page.on("response", (res) => {
      if (res.status() < 400) return;
      if (res.status() === 404 && EMPTY_SINGLE.test(new URL(res.url()).pathname)) return;
      problems.push(`HTTP ${res.status()} ${res.url()}`);
    });
    await page.route("**/*", (request) => request.request().method() === "GET"
      ? request.continue() : request.fulfill({ status: 204, body: "" }));
    const response = await page.goto(base + route, { waitUntil: "networkidle" });
    const text = await page.locator("body").innerText();
    const h1 = await page.locator("h1").count();
    if (response.status() !== 200) problems.push(`HTTP ${response.status()}`);
    if (ERROR_VIEW.test(text)) problems.push("error view shown");
    if (!h1) problems.push("no <h1>");
    if (LEGACY.test(await page.content())) problems.push("legacy content in markup");
    const file = `${outDir}/${view.name}${route === "/" ? "-home" : route.replaceAll("/", "-")}.png`;
    await page.screenshot({ path: file, fullPage: true });
    results.push({ view: view.name, route, status: response.status(), h1, problems, screenshot: file });
    await page.close();
  }
  await context.close();
}
await browser.close();
await writeFile(`${outDir}/results.json`, JSON.stringify(results, null, 2));
const failed = results.filter((result) => result.problems.length);
for (const result of failed) console.log("FAIL", result.view, result.route, result.problems.join(" | "));
console.log(`${results.length - failed.length}/${results.length} page checks passed`);
process.exitCode = failed.length ? 1 : 0;
