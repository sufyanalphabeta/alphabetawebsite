// RC3 browser regression suite for the AlfaBeta corporate website.
//
// Usage (from the repository root):
//   PLAYWRIGHT_MODULE=<path to playwright/index.mjs> RC3_BASE_URL=http://127.0.0.1:8095 \
//     node scripts/rc3-browser-suite.mjs
//
// Safety: every non-GET request is intercepted and answered locally, so forms
// are exercised without creating any CMS record. Only GET requests reach the CMS.
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const base = process.env.RC3_BASE_URL || "http://127.0.0.1:8095";
const outDir = process.env.RC3_OUT_DIR || "screenshots/rc3";
const executablePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const ROUTES = [
  "/", "/software", "/services", "/industries", "/about", "/partners", "/clients", "/contact",
  "/contact?topic=commerce", "/success-stories", "/testimonials", "/faq", "/downloads", "/support",
  "/request-demo", "/request-quote", "/commerce",
];
const WIDTHS = [1920, 1440, 1024, 768, 390, 360];
const ERROR_TEXT = /حدث خطأ غير متوقع|النظام غير موجود|Not Found/;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath });
const submitted = [];

async function newPage(context) {
  const page = await context.newPage();
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() === "GET" || request.method() === "HEAD" || request.method() === "OPTIONS") return route.continue();
    submitted.push({ method: request.method(), url: request.url(), body: request.postDataJSON?.() ?? request.postData() });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { id: 0 } }) });
  });
  return page;
}

function watch(page) {
  const log = { console: [], page: [], failed: [], http: [] };
  page.on("console", (m) => { if (m.type() === "error") log.console.push(m.text()); });
  page.on("pageerror", (e) => log.page.push(e.message));
  page.on("requestfailed", (r) => {
    const reason = r.failure()?.errorText ?? "";
    if (!reason.includes("ERR_ABORTED")) log.failed.push(`${r.url()} ${reason}`);
  });
  page.on("response", (r) => { if (r.status() >= 400) log.http.push(`${r.status()} ${r.url()}`); });
  return log;
}

// ── Published products (drives detail-page coverage) ───────────────────────────
const cmsApi = process.env.RC3_CMS_API || `${base}/cms-preview`;
const productProbe = await (await fetch(`${cmsApi}/api/software-products?fields[0]=slug&filters[publishedAt][$notNull]=true&pagination[pageSize]=100`)).json();
const productSlugs = productProbe.data.map((p) => p.slug);
const allRoutes = [...ROUTES, ...productSlugs.map((slug) => `/software/${slug}`)];

// ── 1. Responsive / RTL / images / console / network matrix ───────────────────
const matrix = [];
const internalLinks = new Set();
for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  for (const route of allRoutes) {
    const page = await newPage(context);
    const log = watch(page);
    let status = null; let navigationError = null;
    try {
      const response = await page.goto(new URL(route, base).toString(), { waitUntil: "networkidle", timeout: 30000 });
      status = response?.status() ?? null;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => window.scrollTo(0, 0));
    } catch (error) { navigationError = String(error); }
    const state = navigationError ? null : await page.evaluate(() => ({
      dir: document.documentElement.dir, lang: document.documentElement.lang,
      scrollWidth: document.documentElement.scrollWidth,
      h1: document.querySelectorAll("h1").length,
      text: document.body.innerText.slice(0, 4000),
      brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
      links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
    }));
    if (state && width === 1440) for (const href of state.links) if (href?.startsWith("/") && !href.startsWith("//")) internalLinks.add(href.split("#")[0]);
    const errors = [];
    if (status !== 200) errors.push(`status ${status}`);
    if (navigationError) errors.push(navigationError);
    if (state) {
      if (state.dir !== "rtl" || state.lang !== "ar") errors.push(`dir/lang ${state.dir}/${state.lang}`);
      if (state.scrollWidth > width) errors.push(`overflow ${state.scrollWidth}>${width}`);
      if (state.brokenImages.length) errors.push(`broken images ${state.brokenImages.join(", ")}`);
      if (state.h1 !== 1) errors.push(`h1 count ${state.h1}`);
      if (ERROR_TEXT.test(state.text)) errors.push("error/not-found text rendered");
    }
    if (log.console.length) errors.push(`console: ${log.console.join(" | ")}`);
    if (log.page.length) errors.push(`pageerror: ${log.page.join(" | ")}`);
    if (log.failed.length) errors.push(`requestfailed: ${log.failed.join(" | ")}`);
    if (log.http.length) errors.push(`http: ${log.http.join(" | ")}`);
    matrix.push({ route, width, ok: errors.length === 0, errors });
    await page.close();
  }
  await context.close();
}

// ── 2. Internal link check ─────────────────────────────────────────────────────
const linkResults = [];
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(context);
  for (const href of [...internalLinks].sort()) {
    const response = await page.goto(new URL(href, base).toString(), { waitUntil: "networkidle", timeout: 30000 }).catch(() => null);
    const text = await page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => "");
    const ok = response?.status() === 200 && !ERROR_TEXT.test(text);
    linkResults.push({ href, ok });
  }
  await context.close();
}

// ── 3. Interaction checks ──────────────────────────────────────────────────────
const checks = [];
const check = (name, ok, detail = "") => checks.push({ name, ok: Boolean(ok), detail });

{ // Desktop mega menu lists the CMS-published products
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(context);
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: "البرمجيات" });
  await trigger.hover();
  await trigger.click();
  await page.waitForTimeout(600);
  const items = await page.locator(".d06-mega-menu .d06-mega-item").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  const expected = productSlugs.map((s) => `/software/${s}`);
  check("mega menu shows every published product", expected.every((h) => items.includes(h)) && items.length === expected.length, items.join(" "));
  await page.keyboard.press("Escape");
  check("mega menu closes with Escape", (await page.locator(".d06-mega-menu").count()) === 0);
  await page.getByRole("link", { name: "AlfaBeta Commerce" }).first().click();
  await page.waitForURL("**/commerce");
  check("top bar Commerce link opens /commerce", page.url().endsWith("/commerce"));
  await context.close();
}

{ // Mobile navigation
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await newPage(context);
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  const nav = page.locator("#mobile-navigation");
  check("mobile menu opens", await nav.isVisible());
  await nav.locator("summary").first().click();
  await page.waitForTimeout(800);
  const productLinks = await nav.locator("details a").count();
  check("mobile software list shows products", productLinks >= productSlugs.length, String(productLinks));
  check("mobile menu has Commerce link", (await nav.locator('a[href="/commerce"]').count()) === 1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check("no overflow with mobile menu open", !overflow);
  await page.keyboard.press("Escape");
  check("mobile menu closes with Escape", !(await nav.isVisible().catch(() => false)));
  await context.close();
}

{ // Product filters
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(context);
  await page.goto(`${base}/software`, { waitUntil: "networkidle" });
  const filters = page.locator(".ab-software-filters button");
  const filterCount = await filters.count();
  const cards = () => page.locator("#software-products a[href^='/software/']").count();
  const all = await cards();
  let filteredOk = filterCount > 1;
  for (let i = 1; i < filterCount; i += 1) {
    await filters.nth(i).click();
    const n = await cards();
    if (!(n > 0 && n <= all) || (await filters.nth(i).getAttribute("aria-pressed")) !== "true") filteredOk = false;
  }
  await filters.first().click();
  check("software category filters narrow and reset the grid", filteredOk && (await cards()) === all, `${filterCount - 1} filters, ${all} products`);
  await context.close();
}

{ // Dark mode
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await newPage(context);
  for (const route of ["/", "/commerce", "/software", "/contact"]) {
    await page.goto(`${base}${route}`, { waitUntil: "networkidle" });
    if (!(await page.evaluate(() => document.documentElement.classList.contains("dark")))) {
      await page.getByRole("button", { name: "التبديل إلى الوضع الداكن" }).first().click();
    }
    const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(`dark mode applies on ${route}`, dark && bg !== "rgb(255, 255, 255)", bg);
    if (route === "/commerce") await page.screenshot({ path: `${outDir}/commerce-dark-1440.png`, fullPage: true });
  }
  await context.close();
}

{ // Commerce page and the "create your store" action
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await newPage(context);
    const log = watch(page);
    await page.goto(`${base}/commerce`, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${outDir}/commerce-light-${width}.png`, fullPage: true });
    const external = await page.locator("main a[href^='http']").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    check(`commerce@${width}: no external links while no platform URL is configured`, external.length === 0, external.join(" "));
    const create = page.locator("main .ab-software-hero a.ab-button-primary");
    const href = await create.getAttribute("href");
    check(`commerce@${width}: create-store action falls back to a Commerce inquiry`, href === "/contact?topic=commerce", href ?? "");
    for (const heading of ["كيف تعمل المنصة؟", "قوالب حسب النشاط", "الاشتراكات", "WHITE-LABEL MOBILE APPS", "ضمن خطتنا التطويرية"]) {
      check(`commerce@${width}: section "${heading}" present`, (await page.getByText(heading, { exact: true }).count()) > 0);
    }
    check(`commerce@${width}: no prices shown`, !/(د\.ل|LYD|\$|دينار)\s*\d|\d+\s*(د\.ل|LYD|دينار)/.test(await page.locator("main").innerText()));
    await page.getByRole("link", { name: "اكتشف المنصة" }).click();
    await page.waitForTimeout(400);
    check(`commerce@${width}: "discover" scrolls to the overview`, page.url().endsWith("#commerce-overview"));
    await create.click();
    await page.waitForURL("**/contact?topic=commerce");
    await page.waitForLoadState("networkidle");
    check(`commerce@${width}: inquiry opens contact with Commerce topic`, (await page.locator(".ab-contact-topic").innerText()).includes("AlfaBeta Commerce"));
    check(`commerce@${width}: no console or network errors`, !log.console.length && !log.page.length && !log.http.length, [...log.console, ...log.http].join(" | "));
    await context.close();
  }
}

{ // Forms (submissions intercepted; nothing reaches the CMS)
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(context);
  await page.goto(`${base}/contact?topic=commerce`, { waitUntil: "networkidle" });
  const before = submitted.length;
  await page.fill("#contact-name", "اختبار آلي");
  await page.fill("#contact-email", "qa@example.invalid");
  await page.fill("#contact-message", "رسالة اختبار — لا تُرسل");
  await page.getByRole("button", { name: "إرسال الرسالة" }).click();
  await page.getByText("تم استلام رسالتك بنجاح").waitFor({ timeout: 5000 });
  const sent = submitted[before];
  check("contact form posts Commerce subject (intercepted)", sent?.url.includes("/api/contact-submissions") && sent?.body?.data?.subject === "استفسار عن منصة AlfaBeta Commerce", JSON.stringify(sent?.body?.data ?? {}));

  await page.goto(`${base}/contact`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "إرسال الرسالة" }).click();
  const invalid = await page.evaluate(() => [...document.querySelectorAll("form :invalid")].length);
  check("contact form blocks empty submission", invalid > 0 && submitted.length === before + 1);

  for (const kind of ["request-demo", "request-quote"]) {
    const slug = productSlugs[0];
    await page.goto(`${base}/${kind}?product=${slug}`, { waitUntil: "networkidle" });
    const selected = await page.locator(`#request-${kind.replace("request-", "")}-product`).inputValue();
    check(`${kind}: product preselected from URL`, selected === slug, selected);
    const formBefore = submitted.length;
    for (const input of await page.locator("form input[required], form textarea[required]").all()) {
      const type = await input.getAttribute("type");
      await input.fill(type === "email" ? "qa@example.invalid" : type === "tel" ? "0910000000" : "اختبار آلي");
    }
    await page.locator("form button[type=submit]").click();
    await page.waitForTimeout(1200);
    check(`${kind}: submission intercepted, not sent`, submitted.length === formBefore + 1, submitted[formBefore]?.url ?? "no request");
  }
  await context.close();
}

await browser.close();

const failedMatrix = matrix.filter((m) => !m.ok);
const failedLinks = linkResults.filter((l) => !l.ok);
const failedChecks = checks.filter((c) => !c.ok);
const summary = {
  base, generatedAt: new Date().toISOString(),
  routes: allRoutes.length, viewports: WIDTHS.length,
  matrix: { total: matrix.length, failed: failedMatrix.length },
  links: { total: linkResults.length, failed: failedLinks.length },
  interactions: { total: checks.length, failed: failedChecks.length },
  interceptedSubmissions: submitted.length,
};
await writeFile(`${outDir}/browser-suite.json`, JSON.stringify({ summary, failedMatrix, failedLinks, checks, matrix, linkResults }, null, 2));
console.log(JSON.stringify(summary, null, 2));
for (const f of failedMatrix.slice(0, 25)) console.log("MATRIX", f.width, f.route, f.errors.join(" || ").slice(0, 400));
for (const f of failedLinks) console.log("LINK", f.href);
for (const c of failedChecks) console.log("CHECK", c.name, c.detail.slice(0, 300));
if (failedMatrix.length || failedLinks.length || failedChecks.length) process.exitCode = 1;
