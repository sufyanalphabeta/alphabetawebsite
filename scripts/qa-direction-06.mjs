import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const chromeCandidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];
const chrome = chromeCandidates.find(existsSync);
if (!chrome) throw new Error("Chrome or Edge was not found.");

const port = 9223;
const profile = await mkdtemp(join(tmpdir(), "alphabeta-direction-06-"));
const outputDir = resolve("screenshots");
await mkdir(outputDir, { recursive: true });

const browser = spawn(chrome, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--no-default-browser-check",
  "--remote-allow-origins=*",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "inherit"] });

const delay = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
async function waitForChrome() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try { return await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); }
    catch { await delay(250); }
  }
  throw new Error("Chrome DevTools did not become ready.");
}

function connect(url) {
  const socket = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  const ready = new Promise((resolveReady, rejectReady) => {
    socket.addEventListener("open", resolveReady, { once: true });
    socket.addEventListener("error", rejectReady, { once: true });
  });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const waiter = pending.get(message.id);
      if (waiter) {
        pending.delete(message.id);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result);
      }
      return;
    }
    for (const listener of listeners.get(message.method) ?? []) listener(message.params);
  });
  return {
    ready,
    on(method, listener) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener]);
    },
    async send(method, params = {}) {
      await ready;
      const id = nextId++;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolveCall, reject) => pending.set(id, { resolve: resolveCall, reject }));
    },
    close: () => socket.close(),
  };
}

async function openPage(width, height) {
  const page = await (await fetch(`http://127.0.0.1:${port}/json/new?http://127.0.0.1:5173/`, { method: "PUT" })).json();
  const cdp = connect(page.webSocketDebuggerUrl);
  await cdp.ready;
  const errors = [];
  cdp.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(`runtime: ${exceptionDetails.text}`));
  cdp.on("Log.entryAdded", ({ entry }) => { if (entry.level === "error") errors.push(`console: ${entry.text}`); });
  cdp.on("Network.loadingFailed", ({ errorText, canceled }) => { if (!canceled) errors.push(`network: ${errorText}`); });
  await Promise.all([
    cdp.send("Page.enable"), cdp.send("Runtime.enable"), cdp.send("Log.enable"), cdp.send("Network.enable"),
    cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 }),
  ]);
  await cdp.send("Page.navigate", { url: "http://127.0.0.1:5173/" });
  await delay(6000);
  return { cdp, errors };
}

async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function inspect(width, height, screenshotName) {
  const { cdp, errors } = await openPage(width, height);
  const state = await evaluate(cdp, `(() => ({
    title: document.title,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    sections: document.querySelectorAll('main section').length,
    h1: document.querySelector('h1')?.textContent?.trim() ?? '',
    main: Boolean(document.querySelector('#main-content')),
    images: [...document.images].map((image) => ({ alt: image.alt, complete: image.complete, naturalWidth: image.naturalWidth })),
  }))()`);

  const interaction = width >= 1024
    ? await evaluate(cdp, `(async () => {
        const button = [...document.querySelectorAll('button')].find((node) => node.textContent.includes('البرمجيات'));
        button?.click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        const opened = button?.getAttribute('aria-expanded');
        const tabs = [...document.querySelectorAll('[role="tab"]')];
        tabs[1]?.click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        const tabSelected = tabs[1]?.getAttribute('aria-selected') ?? null;
        button?.click();
        return { megaMenu: opened, tabSelected };
      })()`)
    : await evaluate(cdp, `(async () => {
        const button = document.querySelector('[aria-controls="mobile-navigation"]');
        button?.click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        const mobileMenu = button?.getAttribute('aria-expanded');
        const navigation = Boolean(document.querySelector('#mobile-navigation'));
        button?.click();
        return { mobileMenu, navigation };
      })()`);

  let screenshot = null;
  if (screenshotName) {
    await evaluate(cdp, `(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 650) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      window.scrollTo(0, 0);
      await new Promise((resolve) => setTimeout(resolve, 500));
    })()`);
    const metrics = await cdp.send("Page.getLayoutMetrics");
    const content = metrics.cssContentSize;
    const image = await cdp.send("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: true, fromSurface: true,
      clip: { x: 0, y: 0, width: content.width, height: content.height, scale: 1 },
    });
    screenshot = resolve(outputDir, screenshotName);
    await writeFile(screenshot, Buffer.from(image.data, "base64"));
  }
  cdp.close();
  return { viewport: `${width}x${height}`, state, interaction, errors: [...new Set(errors)], screenshot };
}

try {
  await waitForChrome();
  const allViewports = [[1920, 1080], [1440, 1000], [1280, 900], [1024, 768], [768, 900], [390, 844], [360, 800]];
  const viewports = process.env.QA_SCREENSHOTS_ONLY === "1" ? [[1440, 1000], [390, 844]] : allViewports;
  const reports = [];
  for (const [width, height] of viewports) {
    const name = width === 1440 ? "direction-06-home-desktop.png" : width === 390 ? "direction-06-home-mobile.png" : null;
    reports.push(await inspect(width, height, name));
  }
  console.log(JSON.stringify(reports, null, 2));
} finally {
  browser.kill();
  await delay(750);
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }).catch(() => {});
}
