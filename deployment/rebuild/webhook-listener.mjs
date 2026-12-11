#!/usr/bin/env node
// Rebuild trigger for the pre-rendered website pages.
//
// Receives Strapi webhooks and runs deployment/rebuild/rebuild-web.sh, which
// builds a new web image, verifies it, switches to it and rolls back on
// failure. Runs on the server host (systemd), next to Docker, with no
// dependencies beyond Node 18+. See docs/redesign/prerender-integration-ar.md.
//
// Guarantees
//   • Only Strapi can trigger it: shared secret in a custom header
//     (X-Rebuild-Token), compared in constant time; the secret lives in the
//     server environment and Strapi's webhook settings, never in the website.
//   • Not reachable by visitors: binds to a private address (default
//     127.0.0.1; on the server the Docker bridge gateway) and is not routed by
//     nginx. Only published-content events of an allow-list of content types
//     count, so visitor form submissions can never start a build.
//   • One build at a time: in-process single flight plus the script's own lock.
//   • Coalescing: events within REBUILD_DEBOUNCE_MS collapse into one build
//     (capped at REBUILD_MAX_WAIT_MS); events during a build cause exactly one
//     follow-up build.
//   • Retry with backoff on failure; every event and run goes to a JSONL log.
//
// Environment
//   REBUILD_WEBHOOK_SECRET   required, ≥ 32 characters
//   REBUILD_LISTEN_HOST      default 127.0.0.1
//   REBUILD_LISTEN_PORT      default 9010
//   REBUILD_DEBOUNCE_MS      default 60000
//   REBUILD_MAX_WAIT_MS      default 300000
//   REBUILD_MAX_ATTEMPTS     default 3
//   REBUILD_RETRY_BASE_MS    default 120000 (doubles each attempt)
//   REBUILD_COMMAND          default "bash deployment/rebuild/rebuild-web.sh"
//                            (split on spaces; run from REBUILD_WORKDIR)
//   REBUILD_WORKDIR          default: repository root (two levels up)
//   REBUILD_LOG_DIR          default deployment/rebuild/logs
//   REBUILD_MODELS           comma list of Strapi model names that affect the
//                            pre-rendered pages (default below)
import { createHash, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { appendFileSync, createWriteStream, mkdirSync, readdirSync, rmSync } from "node:fs";
import http from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const num = (name, fallback) => { const v = Number(env[name]); return Number.isFinite(v) && v >= 0 ? v : fallback; };

const SECRET = env.REBUILD_WEBHOOK_SECRET ?? "";
if (SECRET.length < 32) { console.error("REBUILD_WEBHOOK_SECRET must be set (at least 32 characters)"); process.exit(2); }
const HOST = env.REBUILD_LISTEN_HOST || "127.0.0.1";
const PORT = num("REBUILD_LISTEN_PORT", 9010);
const DEBOUNCE_MS = num("REBUILD_DEBOUNCE_MS", 60_000);
const MAX_WAIT_MS = num("REBUILD_MAX_WAIT_MS", 300_000);
const MAX_ATTEMPTS = Math.max(1, num("REBUILD_MAX_ATTEMPTS", 3));
const RETRY_BASE_MS = num("REBUILD_RETRY_BASE_MS", 120_000);
const WORKDIR = resolve(env.REBUILD_WORKDIR || join(here, "..", ".."));
const COMMAND = (env.REBUILD_COMMAND || "bash deployment/rebuild/rebuild-web.sh").trim().split(/\s+/);
const LOG_DIR = resolve(env.REBUILD_LOG_DIR || join(here, "logs"));
const MODELS = new Set((env.REBUILD_MODELS
  || "software-product,product-category,product-feature,product-module,product-faq,success-story,success-metric,client,download-item,download-category,support-article,support-category,seo-default")
  .split(",").map((m) => m.trim()).filter(Boolean));
const KEEP_RUN_LOGS = 30;

mkdirSync(LOG_DIR, { recursive: true });
const LOG_FILE = join(LOG_DIR, "rebuild.jsonl");
function log(type, data = {}) {
  const line = JSON.stringify({ at: new Date().toISOString(), type, ...data });
  appendFileSync(LOG_FILE, `${line}\n`);
  console.log(line);
}

// ── Authentication ───────────────────────────────────────────────────────────
const digest = (v) => createHash("sha256").update(String(v)).digest();
const SECRET_DIGEST = digest(SECRET);
const authorized = (req) => {
  const given = req.headers["x-rebuild-token"];
  return typeof given === "string" && timingSafeEqual(digest(given), SECRET_DIGEST);
};
const failures = new Map(); // remote address → recent failure timestamps
function tooManyFailures(addr) {
  const now = Date.now();
  const recent = (failures.get(addr) ?? []).filter((t) => now - t < 10 * 60_000);
  failures.set(addr, recent);
  return recent.length >= 10;
}

// ── Event filter ─────────────────────────────────────────────────────────────
// Strapi 5 payload: { event, model, uid, entry: { publishedAt, ... } }
function relevance(payload) {
  const { event, model, entry } = payload ?? {};
  if (event === "trigger-test") return { build: false, reason: "test event from Strapi" };
  if (typeof event !== "string" || !event.startsWith("entry.")) return { build: false, reason: `ignored event ${event}` };
  if (!MODELS.has(model)) return { build: false, reason: `model ${model} does not affect pre-rendered pages` };
  if (["entry.publish", "entry.unpublish", "entry.delete"].includes(event)) return { build: true };
  // create/update of a draft does not change what visitors see
  if (entry && entry.publishedAt === null) return { build: false, reason: "draft change" };
  return { build: true };
}

// ── Scheduler: coalescing, single flight, retry ──────────────────────────────
const state = { pending: [], firstPendingAt: 0, timer: null, running: false, followUp: false, attempt: 0, lastRun: null };

function schedule(delay) {
  clearTimeout(state.timer);
  state.timer = setTimeout(start, delay);
}

function enqueue(reason) {
  state.pending.push(reason);
  if (state.running) { state.followUp = true; return; }
  if (!state.firstPendingAt) state.firstPendingAt = Date.now();
  const waited = Date.now() - state.firstPendingAt;
  schedule(Math.max(0, Math.min(DEBOUNCE_MS, MAX_WAIT_MS - waited)));
}

function pruneRunLogs() {
  const runs = readdirSync(LOG_DIR).filter((f) => f.startsWith("run-")).sort();
  for (const f of runs.slice(0, Math.max(0, runs.length - KEEP_RUN_LOGS))) rmSync(join(LOG_DIR, f), { force: true });
}

function start() {
  if (state.running) { state.followUp = true; return; }
  state.running = true;
  state.attempt += 1;
  const reasons = state.pending.splice(0);
  state.firstPendingAt = 0;
  const id = new Date().toISOString().replace(/[:.]/g, "-");
  const runLog = join(LOG_DIR, `run-${id}.log`);
  const out = createWriteStream(runLog);
  const started = Date.now();
  log("build-start", { id, attempt: state.attempt, events: reasons.length, reasons: reasons.slice(0, 20), runLog });

  const child = spawn(COMMAND[0], COMMAND.slice(1), { cwd: WORKDIR, env: { ...env, REBUILD_WEBHOOK_SECRET: "" }, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.pipe(out, { end: false });
  child.stderr.pipe(out, { end: false });
  child.on("error", (error) => finish(-1, `spawn failed: ${error.message}`));
  child.on("close", (code) => finish(code ?? -1));

  function finish(code, note) {
    if (!state.running) return;
    out.end();
    state.running = false;
    const result = { id, attempt: state.attempt, exitCode: code, seconds: Math.round((Date.now() - started) / 1000), runLog, note: note ?? meaning(code) };
    state.lastRun = { ...result, finishedAt: new Date().toISOString() };
    pruneRunLogs();
    if (code === 0) {
      log("build-ok", result);
      state.attempt = 0;
      if (state.followUp) { state.followUp = false; enqueue("changes received during the previous build"); }
      return;
    }
    if (code === 31) log("build-critical", { ...result, action: "rollback failed: manual intervention needed, no retry" });
    else log("build-failed", result);
    const events = [...reasons];
    if (code !== 31 && state.attempt < MAX_ATTEMPTS) {
      const delay = RETRY_BASE_MS * 2 ** (state.attempt - 1);
      log("retry-scheduled", { inSeconds: Math.round(delay / 1000), nextAttempt: state.attempt + 1 });
      state.pending.unshift(...events);
      state.followUp = false;
      schedule(delay);
    } else {
      log("gave-up", { attempts: state.attempt, note: "site keeps the last good version; next content change will try again" });
      state.attempt = 0;
      if (state.followUp) { state.followUp = false; enqueue("changes received during the failed build"); }
    }
  }
}

function meaning(code) {
  return ({
    0: "new version live",
    10: "build failed (CMS unreachable or pre-render error); site unchanged",
    20: "candidate failed verification; site unchanged",
    30: "new version failed after switch; rolled back to previous version",
    31: "rollback failed",
    40: "another rebuild holds the lock",
  })[code] ?? "unexpected failure";
}

// ── HTTP ─────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const addr = req.socket.remoteAddress ?? "?";
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };

  if (req.method === "GET" && req.url === "/healthz") {
    return reply(200, { ok: true, running: state.running, queued: state.pending.length, followUp: state.followUp, lastRun: state.lastRun });
  }
  if (req.method !== "POST" || req.url !== "/hooks/strapi") return reply(404, { error: "not found" });
  if (tooManyFailures(addr)) { log("rejected", { addr, reason: "too many failed attempts" }); return reply(429, { error: "too many requests" }); }
  if (!authorized(req)) {
    failures.get(addr)?.push(Date.now()) ?? failures.set(addr, [Date.now()]);
    log("rejected", { addr, reason: "missing or wrong token" });
    req.resume();
    return reply(401, { error: "unauthorized" });
  }

  let size = 0; const chunks = [];
  req.on("data", (c) => { size += c.length; if (size > 256 * 1024) { req.destroy(); } else chunks.push(c); });
  req.on("end", () => {
    let payload;
    try { payload = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(400, { error: "invalid JSON" }); }
    const decision = relevance(payload);
    const summary = { event: payload?.event, model: payload?.model, documentId: payload?.entry?.documentId, slug: payload?.entry?.slug };
    if (!decision.build) { log("ignored", { ...summary, reason: decision.reason }); return reply(202, { accepted: false, reason: decision.reason }); }
    log("accepted", summary);
    enqueue(`${summary.event} ${summary.model}${summary.slug ? ` ${summary.slug}` : ""}`);
    reply(202, { accepted: true, running: state.running, debounceSeconds: Math.round(DEBOUNCE_MS / 1000) });
  });
});
server.requestTimeout = 10_000;
server.listen(PORT, HOST, () => log("listening", { host: HOST, port: PORT, models: [...MODELS], debounceMs: DEBOUNCE_MS, maxAttempts: MAX_ATTEMPTS }));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { log("stopping", { signal, buildRunning: state.running }); server.close(); process.exit(0); });
