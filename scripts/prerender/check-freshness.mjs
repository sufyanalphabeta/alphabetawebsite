// Stale-snapshot scenarios for pre-rendered pages (responses altered in the test browser only).
//   PLAYWRIGHT_MODULE=… node scripts/prerender/check-freshness.mjs <baseUrl>
import { pathToFileURL } from "node:url";
const [base] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const route = "/software/rakiza-erp-system";
const results = [];

async function run(name, setup, verify) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const messages = [];
  page.on("pageerror", (e) => messages.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") messages.push(m.text().slice(0, 160)); });
  await setup(page);
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const outcome = await verify(page);
  results.push({ name, ...outcome, pageErrors: messages.filter((m) => m.startsWith("pageerror")) });
  await page.close();
}

// 1. Content edited in Strapi after the snapshot was built: live text must win.
await run("edited title in CMS after build", async (page) => {
  await page.route("**/api/software-products?**", async (r) => {
    const res = await r.fetch(); const json = await res.json();
    if (json.data?.[0]?.name_ar) json.data[0].name_ar = "عنوان محدّث من Strapi";
    await r.fulfill({ response: res, json });
  });
}, async (page) => {
  const h1 = await page.locator("h1").innerText();
  return { ok: h1.includes("عنوان محدّث من Strapi"), detail: h1 };
});

// 2. Product unpublished after the build: snapshot must not stay on screen.
await run("product unpublished after build", async (page) => {
  await page.route("**/api/software-products?**", (r) => r.fulfill({ json: { data: [], meta: { pagination: { total: 0 } } } }));
}, async (page) => {
  const text = await page.locator("main").innerText();
  return { ok: text.includes("النظام غير موجود"), detail: text.slice(0, 80) };
});

// 3. CMS unreachable at runtime: must behave like the non-pre-rendered site
//    (existing error page with reload button), never a blank or half-hydrated page.
await run("CMS unreachable at runtime (same as current site)", async (page) => {
  await page.route("**/api/**", (r) => r.abort());
}, async (page) => {
  const text = await page.locator("#root").innerText();
  return { ok: text.includes("حدث خطأ غير متوقع") && text.includes("إعادة تحميل الصفحة"), detail: text.slice(0, 80) };
});

await browser.close();
for (const r of results) console.log(r.ok ? "PASS" : "FAIL", r.name, "|", r.detail.replace(/\s+/g, " ").slice(0, 90), r.pageErrors.length ? `| ${r.pageErrors.join(" ")}` : "");
if (results.some((r) => !r.ok)) process.exitCode = 1;
