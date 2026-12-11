// Verifies pre-rendered pages hydrate in place (same DOM nodes, no mismatch fallback).
//   PLAYWRIGHT_MODULE=… node scripts/prerender/check-hydration.mjs <baseUrl> <outJson>
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const [base, out] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const report = JSON.parse(await readFile(process.env.PRERENDER_REPORT ?? "apps/web/dist-ssr/prerender-report.json", "utf8"));
const routes = (report.pages ?? report.report).filter((r) => !r.skipped).map((r) => r.route);
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const results = [];
for (const [width, scheme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  for (const route of routes) {
    const page = await context.newPage();
    const messages = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) messages.push(m.text().slice(0, 200)); });
    page.on("pageerror", (e) => messages.push(e.message));
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
      window.__preH1 = document.querySelector("#root h1");
      window.__preImg = document.querySelector("#root main img");
    }));
    await page.goto(new URL(route, base).toString(), { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => ({
      prerendered: Boolean(window.__preH1),
      sameH1: window.__preH1 === document.querySelector("#root h1") && window.__preH1?.isConnected,
      sameImg: !window.__preImg || (window.__preImg === document.querySelector("#root main img") && window.__preImg.isConnected),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      dark: document.documentElement.classList.contains("dark"),
    }));
    const ok = state.prerendered && state.sameH1 && state.sameImg && !state.overflow && messages.length === 0;
    results.push({ route, width, scheme, ok, ...state, messages });
    await page.close();
  }
  await context.close();
}
await browser.close();
await writeFile(out, JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`hydration checks: ${results.length - bad.length}/${results.length} ok`);
for (const r of bad) console.log("FAIL", r.width, r.scheme, r.route, JSON.stringify({ ...r, route: undefined }).slice(0, 400));
