// P8-CLEAN content lifecycle through the real Strapi admin, on an isolated database.
//
// Usage (from the repository root), one stage at a time:
//   PLAYWRIGHT_MODULE=<playwright/index.mjs> P8_CMS_URL=http://127.0.0.1:1389 P8_SITE_URL=http://127.0.0.1:3998 \
//   P8_ADMIN_EMAIL=<test admin> P8_ADMIN_PASSWORD_FILE=<file> node scripts/p8-clean-lifecycle.mjs <stage>
// Stages: product, publish, site-published, edit, site-edited, unpublish, site-unpublished,
//         delete, others, site-others, others-delete, site-final
// The website stages rebuild apps/web (build + prerender) against the same CMS.
import { execSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const cms = process.env.P8_CMS_URL || "http://127.0.0.1:1389";
const site = process.env.P8_SITE_URL || "http://127.0.0.1:3998";
const outDir = process.env.P8_OUT_DIR || "screenshots/p8-clean/lifecycle";
const stateFile = `${outDir}/state.json`;
const executablePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const brand = "apps/web/public/brand";
const PRODUCT = { name: "نظام دورة المحتوى", slug: "p8-lifecycle-system", category: "أنظمة اختبار الدورة" };
const stage = process.argv[2];

await mkdir(outDir, { recursive: true });
const state = existsSync(stateFile) ? JSON.parse(await readFile(stateFile, "utf8")) : { log: [] };
const record = async (step, detail = {}) => {
  state.log.push({ stage, step, ...detail });
  await writeFile(stateFile, JSON.stringify(state, null, 2));
  console.log("ok", step, Object.keys(detail).length ? JSON.stringify(detail) : "");
};

// ── Website checks ───────────────────────────────────────────────────────────
function rebuild() {
  execSync("pnpm run build:prerendered", {
    cwd: "apps/web", stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, VITE_STRAPI_URL: cms, VITE_PUBLIC_URL: "https://p8.example.test" },
  });
}
async function get(path) {
  const response = await fetch(site + path);
  return { status: response.status, text: await response.text() };
}
async function expectPage(path, status, includes = [], excludes = []) {
  const { status: actual, text } = await get(path);
  if (actual !== status) throw new Error(`${path}: HTTP ${actual}, expected ${status}`);
  for (const value of includes) if (!text.includes(value)) throw new Error(`${path}: missing ${value}`);
  for (const value of excludes) if (text.includes(value)) throw new Error(`${path}: still contains ${value}`);
  await record(`site ${path} → ${status}`);
}

// ── Strapi admin ─────────────────────────────────────────────────────────────
let browser;
let page;
async function admin() {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  browser = await chromium.launch({ headless: true, executablePath });
  // Strapi rate-limits admin logins, so one session is kept outside the repository (P8_AUTH_STATE).
  const authState = process.env.P8_AUTH_STATE;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 },
    ...(authState && existsSync(authState) ? { storageState: authState } : {}) });
  page = await context.newPage();
  await page.goto(`${cms}/admin`);
  const login = page.getByRole("button", { name: /login/i });
  await Promise.race([login.waitFor({ timeout: 30000 }), page.getByRole("link", { name: /Content Manager/ }).first().waitFor({ timeout: 30000 })]);
  if (await login.count()) {
    await page.getByLabel(/email/i).fill(process.env.P8_ADMIN_EMAIL);
    await page.getByLabel(/password/i).first().fill(readFileSync(process.env.P8_ADMIN_PASSWORD_FILE, "utf8"));
    await page.getByLabel(/remember me/i).check();
    await page.getByRole("button", { name: /login/i }).click();
    await page.waitForURL(/\/admin\/?$/, { timeout: 30000 });
    if (authState) await context.storageState({ path: authState });
  }
}
const field = (name) => page.getByLabel(new RegExp(`^${name}\\*?$`));
async function openCreate(uid) {
  await page.goto(`${cms}/admin/content-manager/collection-types/${uid}/create`);
  await page.getByRole("button", { name: "Save" }).waitFor();
}
async function openEntry(uid, documentId) {
  await page.goto(`${cms}/admin/content-manager/collection-types/${uid}/${documentId}`);
  await page.getByRole("button", { name: "Save" }).waitFor();
}
async function fillFields(values) {
  for (const [name, value] of Object.entries(values)) await field(name).fill(value);
}
async function relate(name, text) {
  const box = page.getByRole("combobox", { name: new RegExp(`^${name}`) });
  await box.click();
  await box.fill(text);
  await page.getByRole("option", { name: new RegExp(text) }).first().click();
}
async function upload(index, file) {
  await page.getByRole("button", { name: "Add asset" }).nth(index).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Upload from device" }).click();
  await (await chooser).setFiles(file);
  await page.getByText("Upload successful!").waitFor({ timeout: 30000 });
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click().catch(() => {});
}
async function documentAction(button, toast) {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByText(toast).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
}
const currentDocumentId = () => page.url().match(/\/([a-z0-9]{24})(?:\?|$)/)?.[1];
async function create(uid, values, { relations = {}, media = [], publish = false } = {}) {
  await openCreate(uid);
  await fillFields(values);
  for (const [index, file] of media) await upload(index, file);
  for (const [name, text] of Object.entries(relations)) await relate(name, text);
  await documentAction("Save", /Saved/);
  if (publish) await documentAction("Publish", /Published/);
  const documentId = currentDocumentId();
  if (!documentId) throw new Error(`no documentId after saving ${uid}`);
  return documentId;
}
async function menuAction(menu, item, confirm) {
  await page.getByRole("button", { name: menu }).click();
  await page.getByRole("menuitem", { name: item }).click();
  if (confirm) await page.getByRole("alertdialog").getByRole("button", { name: confirm }).click();
}
const shot = (name) => page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });

// ── Stages ───────────────────────────────────────────────────────────────────
const product = "api::software-product.software-product";
const stages = {
  async product() {
    await admin();
    state.category = await create("api::product-category.product-category", { name_ar: PRODUCT.category, slug: "p8-lifecycle-category" });
    await record("category created", { documentId: state.category });
    state.product = await create(product, {
      name_ar: PRODUCT.name, slug: PRODUCT.slug, short_description_ar: "وصف أولي للنظام",
    }, { media: [[0, `${brand}/alfabeta-symbol.png`], [1, `${brand}/alfabeta-logo.png`]], relations: { category: PRODUCT.category } });
    await record("product draft with logo and main image", { documentId: state.product });
    state.feature = await create("api::product-feature.product-feature", { title_ar: "ميزة دورة المحتوى" }, { relations: { product: PRODUCT.name } });
    state.module = await create("api::product-module.product-module", { name_ar: "وحدة دورة المحتوى" }, { relations: { product: PRODUCT.name } });
    await record("feature and module linked", { feature: state.feature, module: state.module });
  },
  async publish() {
    await admin();
    await openEntry(product, state.product);
    await documentAction("Publish", /Published/);
    await shot("admin-product-published");
    await record("product published");
  },
  async "site-published"() {
    rebuild();
    await expectPage("/software", 200, [PRODUCT.name]);
    await expectPage(`/software/${PRODUCT.slug}`, 200, [PRODUCT.name, "وصف أولي للنظام", "ميزة دورة المحتوى", "وحدة دورة المحتوى",
      `<link rel="canonical" href="https://p8.example.test/software/${PRODUCT.slug}"`, "/uploads/alfabeta_logo"]);
    await expectPage("/sitemap.xml", 200, [`https://p8.example.test/software/${PRODUCT.slug}`]);
    await siteShot(`/software/${PRODUCT.slug}`, "site-product-published");
    await siteShot("/software", "site-software-list");
  },
  async edit() {
    await admin();
    await openEntry(product, state.product);
    await field("short_description_ar").fill("وصف معدّل بعد النشر");
    await documentAction("Save", /Saved/);
    await documentAction("Publish", /Published/);
    await record("product edited and republished");
  },
  async "site-edited"() {
    rebuild();
    await expectPage(`/software/${PRODUCT.slug}`, 200, ["وصف معدّل بعد النشر"], ["وصف أولي للنظام"]);
  },
  async unpublish() {
    await admin();
    await openEntry(product, state.product);
    await page.getByRole("button", { name: "More document actions" }).click();
    await page.getByRole("menuitem", { name: /Unpublish/ }).click();
    const confirm = page.getByRole("alertdialog").getByRole("button", { name: /Confirm|Unpublish/ });
    if (await confirm.count()) await confirm.first().click();
    await page.getByText(/Unpublished/).first().waitFor({ timeout: 30000 });
    await shot("admin-product-unpublished");
    await record("product unpublished");
  },
  async "site-unpublished"() {
    rebuild();
    await expectPage(`/software/${PRODUCT.slug}`, 404);
    await expectPage("/software", 200, [], [PRODUCT.name]);
    await expectPage("/sitemap.xml", 200, [], [PRODUCT.slug]);
  },
  async delete() {
    await admin();
    for (const [uid, documentId] of [[product, state.product], ["api::product-feature.product-feature", state.feature],
      ["api::product-module.product-module", state.module], ["api::product-category.product-category", state.category]]) {
      await openEntry(uid, documentId);
      await menuAction("More actions", /Delete/, "Confirm");
      await page.getByText(/Deleted/).first().waitFor({ timeout: 30000 });
      await record(`deleted ${uid}`);
    }
  },
  async others() {
    await admin();
    state.others = {};
    state.others.service = await create("api::service.service", { name_ar: "خدمة دورة المحتوى", slug: "p8-service" }, { publish: true });
    state.others.client = await create("api::client.client", { name_ar: "عميل دورة المحتوى", slug: "p8-client" },
      { media: [[0, `${brand}/alfabeta-symbol.png`]], publish: true });
    state.others.partner = await create("api::partner.partner", { name_ar: "شريك دورة المحتوى", slug: "p8-partner" },
      { media: [[0, `${brand}/alfabeta-logo.png`]], publish: true });
    state.others.supportCategory = await create("api::support-category.support-category", { name_ar: "قسم دعم الدورة", slug: "p8-support" });
    state.others.article = await create("api::support-article.support-article", { title_ar: "مقالة دعم الدورة", slug: "p8-article", excerpt_ar: "ملخص المقالة" },
      { relations: { category: "قسم دعم الدورة" }, publish: true });
    state.others.downloadCategory = await create("api::download-category.download-category", { name_ar: "ملفات الدورة", slug: "p8-downloads" });
    state.others.download = await create("api::download-item.download-item", { title_ar: "ملف دورة المحتوى", slug: "p8-file" },
      { media: [[0, `${brand}/alfabeta-favicon-64.png`]], relations: { category: "ملفات الدورة" }, publish: true });
    await record("service, client, partner, support article and download created and published", state.others);
  },
  async "site-others"() {
    rebuild();
    await expectPage("/services", 200, ["خدمة دورة المحتوى"]);
    await expectPage("/clients", 200, ["عميل دورة المحتوى"]);
    await expectPage("/partners", 200, ["شريك دورة المحتوى"]);
    await expectPage("/support/category/p8-support", 200, ["قسم دعم الدورة"]);
    await expectPage("/downloads/category/p8-downloads", 200, ["ملفات الدورة"]);
    for (const path of ["/services", "/clients", "/partners", "/support/category/p8-support", "/downloads/category/p8-downloads"]) {
      await siteShot(path, `site-others${path.replaceAll("/", "-")}`);
    }
  },
  async "others-delete"() {
    await admin();
    const o = state.others;
    for (const [uid, documentId] of [["api::service.service", o.service], ["api::client.client", o.client], ["api::partner.partner", o.partner],
      ["api::support-article.support-article", o.article], ["api::support-category.support-category", o.supportCategory],
      ["api::download-item.download-item", o.download], ["api::download-category.download-category", o.downloadCategory]]) {
      await openEntry(uid, documentId);
      await menuAction("More actions", /Delete/, "Confirm");
      await page.getByText(/Deleted/).first().waitFor({ timeout: 30000 });
      await record(`deleted ${uid}`);
    }
  },
  async "site-final"() {
    rebuild();
    await expectPage("/services", 200, [], ["خدمة دورة المحتوى"]);
    await expectPage("/clients", 200, [], ["عميل دورة المحتوى"]);
    await expectPage("/partners", 200, [], ["شريك دورة المحتوى"]);
    await expectPage("/support/category/p8-support", 404);
    await expectPage("/downloads/category/p8-downloads", 404);
    await expectPage(`/software/${PRODUCT.slug}`, 404);
  },
};

async function siteShot(path, name) {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const viewer = await chromium.launch({ headless: true, executablePath });
  const view = await viewer.newPage({ viewport: { width: 1440, height: 900 } });
  await view.goto(site + path, { waitUntil: "networkidle" });
  await view.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
  await viewer.close();
}

if (!stages[stage]) throw new Error(`Unknown stage ${stage}`);
try {
  await stages[stage]();
  console.log(`PASS ${stage}`);
} catch (error) {
  if (page) await shot(`failure-${stage}`).catch(() => {});
  console.error(`FAIL ${stage}: ${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
