import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const base = process.env.RC2_BASE_URL || "http://127.0.0.1:8095";
const prior = JSON.parse(await readFile("screenshots/rc1/browser-responsive-final.json", "utf8"));
const routes = [...new Set(prior.results.map((entry) => entry.route))];
const widths = [...new Set(prior.results.map((entry) => entry.width))];
const browser = await chromium.launch({ headless: true, executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const results = [];

try {
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const route of routes) {
      const consoleErrors = [];
      const pageErrors = [];
      const failedRequests = [];
      const onConsole = (message) => { if (message.type() === "error") consoleErrors.push(message.text()); };
      const onPageError = (error) => pageErrors.push(error.message);
      const onFailed = (request) => failedRequests.push(`${request.url()}: ${request.failure()?.errorText}`);
      page.on("console", onConsole);
      page.on("pageerror", onPageError);
      page.on("requestfailed", onFailed);
      let status = null;
      let navigationError = null;
      try {
        const response = await page.goto(new URL(route, base), { waitUntil: "networkidle", timeout: 20000 });
        status = response?.status() ?? null;
      } catch (error) { navigationError = String(error); }
      const state = navigationError ? null : await page.evaluate(() => ({
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        brokenImages: [...document.images].filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.src),
      }));
      results.push({ route, width, status, navigationError, state, consoleErrors, pageErrors, failedRequests });
      page.off("console", onConsole);
      page.off("pageerror", onPageError);
      page.off("requestfailed", onFailed);
    }
    await context.close();
  }
} finally { await browser.close(); }

const failures = results.filter((entry) => entry.status !== 200 || entry.navigationError ||
  entry.state?.dir !== "rtl" || entry.state?.lang !== "ar" ||
  entry.state?.scrollWidth > entry.width || entry.state?.brokenImages.length ||
  entry.consoleErrors.length || entry.pageErrors.length || entry.failedRequests.length);
const output = { base, routeCount: routes.length, viewportCount: widths.length,
  checks: results.length, failures: failures.length, failedResults: failures, results };
await writeFile("screenshots/rc2/browser-matrix.json", JSON.stringify(output, null, 2));
console.log(JSON.stringify({ routeCount: routes.length, viewportCount: widths.length, checks: results.length, failures: failures.length }));
if (failures.length) process.exitCode = 1;
