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
//   • Nothing from a request reaches the command: the command line is fixed at
//     start-up, run without a shell, with a minimal environment; payload values
//     are only filtered and logged (sanitised, truncated).
//   • Least privilege (production): this process runs as an unprivileged user
//     without Docker access and starts the rebuild through one sudo rule
//     (REBUILD_COMMAND="sudo -n -u deploy /…/rebuild-web.sh"), see
//     alphabeta-web-rebuild.service.example.
//
// Environment
//   REBUILD_WEBHOOK_SECRET_FILE  file holding the secret (preferred; e.g. a
//                            systemd credential), or
//   REBUILD_WEBHOOK_SECRET   the secret itself; either way ≥ 32 characters
//   REBUILD_LISTEN_HOST      default 127.0.0.1; private IPv4 or loopback only
//   REBUILD_ALLOWED_SOURCES  private IPv4 CIDRs or exact IPs; must be explicit
//                            for non-loopback. Loopback default: 127.0.0.1,::1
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
import { appendFileSync, chmodSync, createWriteStream, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import { isIP } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const num = (name, fallback) => { const v = Number(env[name]); return Number.isFinite(v) && v >= 0 ? v : fallback; };

const SECRET = (env.REBUILD_WEBHOOK_SECRET_FILE ? readFileSync(env.REBUILD_WEBHOOK_SECRET_FILE, "utf8") : env.REBUILD_WEBHOOK_SECRET ?? "").trim();
delete env.REBUILD_WEBHOOK_SECRET;            // never inherited by anything we start
if (SECRET.length < 32 || new Set(SECRET).size < 8) { console.error("webhook secret missing or weak: set REBUILD_WEBHOOK_SECRET_FILE (≥ 32 random characters)"); process.exit(2); }
const HOST = env.REBUILD_LISTEN_HOST || "127.0.0.1";

// ── Source address allow-list ────────────────────────────────────────────────
const ipv4ToInt = (ip) => ip.split(".").reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
const PRIVATE_V4 = [["127.0.0.0", 8], ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16]];
const maskFor = (bits) => bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
const privateV4 = (ip, bits) => PRIVATE_V4.some(([network, prefix]) =>
  bits >= prefix && (ipv4ToInt(ip) & maskFor(prefix)) === (ipv4ToInt(network) & maskFor(prefix)));
const privateBinding = (ip) => ip === "::1" || (isIP(ip) === 4 && privateV4(ip, 32));
const sourceSetting = env.REBUILD_ALLOWED_SOURCES ?? "127.0.0.1,::1";
let ALLOWED;
try {
  if (!privateBinding(HOST)) throw new Error("listener requires a literal private IPv4 address or loopback");
  if (!env.REBUILD_ALLOWED_SOURCES && HOST !== "::1" && !HOST.startsWith("127.")) {
    throw new Error("set REBUILD_ALLOWED_SOURCES for a non-loopback listener");
  }
  ALLOWED = sourceSetting.split(",").map((rule) => {
    const [ip, prefix, ...extra] = rule.trim().split("/");
    if (ip === "::1" && prefix === undefined) return { ip };
    if (extra.length || isIP(ip) !== 4 || (prefix !== undefined && !/^(0|[1-9]|[12][0-9]|3[0-2])$/.test(prefix))) {
      throw new Error("invalid source address or IPv4 CIDR");
    }
    const bits = prefix === undefined ? 32 : Number(prefix);
    const mask = maskFor(bits);
    const net = (ipv4ToInt(ip) & mask) >>> 0;
    if (!privateV4(ip, bits) || net !== ipv4ToInt(ip)) throw new Error("source must be a private address or an aligned private CIDR");
    return { mask, net };
  });
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
function sourceAllowed(addr) {
  const a = (addr ?? "").replace(/^::ffff:/, "");
  if (isIP(a) === 4) return ALLOWED.some((r) => r.mask !== undefined && ((ipv4ToInt(a) & r.mask) >>> 0) === r.net);
  return ALLOWED.some((r) => r.ip === a);
}
const PORT = num("REBUILD_LISTEN_PORT", 9010);
const DEBOUNCE_MS = num("REBUILD_DEBOUNCE_MS", 60_000);
const MAX_WAIT_MS = num("REBUILD_MAX_WAIT_MS", 300_000);
const MAX_ATTEMPTS = Math.max(1, num("REBUILD_MAX_ATTEMPTS", 3));
const RETRY_BASE_MS = num("REBUILD_RETRY_BASE_MS", 120_000);
const WORKDIR = resolve(env.REBUILD_WORKDIR || join(here, "..", ".."));
const COMMAND = Object.freeze((env.REBUILD_COMMAND || "bash deployment/rebuild/rebuild-web.sh").trim().split(/\s+/));
// Minimal environment for the rebuild (sudo resets it anyway in production).
const CHILD_ENV_KEYS = /^(PATH|HOME|USER|LOGNAME|LANG|LC_ALL|TZ|TMPDIR|DOCKER_HOST|DOCKER_CONFIG|COMPOSE_[A-Z_]+|ENV_FILE|WEB_SERVICE|PROXY_SERVICE|PUBLIC_CHECK_URL|ROLLBACK_IMAGE|STATE_DIR|DRAIN_SECONDS|REBUILD_CONFIG|REBUILD_WORKDIR)$/;
const childEnv = process.platform === "win32"   // local testing on Windows needs the full profile
  ? Object.fromEntries(Object.entries(env).filter(([k]) => !/SECRET|TOKEN|PASS/i.test(k)))
  : Object.fromEntries(Object.entries(env).filter(([k]) => CHILD_ENV_KEYS.test(k)));
const LOG_DIR = resolve(env.REBUILD_LOG_DIR || join(here, "logs"));
const MODELS = new Set((env.REBUILD_MODELS
  || "software-product,product-category,product-feature,product-module,product-faq,success-story,success-metric,client,download-item,download-category,support-article,support-category,seo-default,page,site-setting,navigation-header,navigation-footer,company-profile,office,service,industry,partner,partner-type,testimonial,faq-item,faq-category")
  .split(",").map((m) => m.trim()).filter(Boolean));
const KEEP_RUN_LOGS = 30;
const MAX_PENDING = 50;

mkdirSync(LOG_DIR, { recursive: true, mode: 0o750 });
const LOG_FILE = join(LOG_DIR, "rebuild.jsonl");
const LOG_MAX_BYTES = 5 * 1024 * 1024;
function log(type, data = {}) {
  const line = JSON.stringify({ at: new Date().toISOString(), type, ...data });
  try { if (statSync(LOG_FILE).size > LOG_MAX_BYTES) renameSync(LOG_FILE, `${LOG_FILE}.1`); } catch { /* first write */ }
  appendFileSync(LOG_FILE, `${line}\n`, { mode: 0o640 });
  console.log(line);
}
/** Request values are logged only as short, plain tokens. */
const clean = (v) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/[^\w.:\-\/]/g, "?").slice(0, 80) : undefined);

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
  if (failures.size > 1000 && !failures.has(addr)) failures.clear();   // bounded memory
  failures.set(addr, recent);
  return recent.length >= 10;
}

// ── Event filter ─────────────────────────────────────────────────────────────
// Strapi 5 payload: { event, model, uid, entry: { publishedAt, ... } }
function relevance(payload) {
  const { event, model, entry } = payload ?? {};
  if (event === "trigger-test") return { build: false, reason: "test event from Strapi" };
  if (!["entry.create", "entry.update", "entry.publish", "entry.unpublish", "entry.delete"].includes(event)) {
    return { build: false, reason: `ignored event ${clean(event)}` };
  }
  if (!MODELS.has(model)) return { build: false, reason: `model ${clean(model)} does not affect pre-rendered pages` };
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
  if (state.pending.length < MAX_PENDING) state.pending.push(reason);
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
  const started = Date.now();
  log("build-start", { id, attempt: state.attempt, events: reasons.length, reasons: reasons.slice(0, 20), runLog });

  const out = createWriteStream(runLog, { mode: 0o640 });
  const child = spawn(COMMAND[0], COMMAND.slice(1), { cwd: WORKDIR, env: childEnv, shell: false, stdio: ["ignore", "pipe", "pipe"] });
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
    if (code === 31) {
      state.attempt = 0;
      state.followUp = false;
      state.pending.length = 0;
      return;
    }
    const events = [...reasons];
    if (state.attempt < MAX_ATTEMPTS) {
      const delay = RETRY_BASE_MS * 2 ** (state.attempt - 1);
      log("retry-scheduled", { inSeconds: Math.round(delay / 1000), nextAttempt: state.attempt + 1 });
      state.pending = [...events, ...state.pending].slice(0, MAX_PENDING);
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
const MAX_BODY = 1024 * 1024;
const server = http.createServer({ connectionsCheckingInterval: 1000 }, (req, res) => {
  const addr = clean(req.socket.remoteAddress) ?? "?";
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };

  if (!sourceAllowed(req.socket.remoteAddress)) {
    log("rejected", { addr, reason: "source address not allowed" });
    req.resume(); return reply(403, { error: "forbidden" });
  }
  if (req.method === "GET" && req.url === "/healthz") {
    const last = state.lastRun && { exitCode: state.lastRun.exitCode, note: state.lastRun.note, finishedAt: state.lastRun.finishedAt };
    return reply(200, { ok: true, running: state.running, queued: state.pending.length, followUp: state.followUp, lastRun: last });
  }
  if (req.method !== "POST" || req.url !== "/hooks/strapi") { req.resume(); return reply(404, { error: "not found" }); }
  if (tooManyFailures(addr)) { log("rejected", { addr, reason: "too many failed attempts" }); req.resume(); return reply(429, { error: "too many requests" }); }
  if (!authorized(req)) {
    failures.get(addr)?.push(Date.now()) ?? failures.set(addr, [Date.now()]);
    log("rejected", { addr, reason: "missing or wrong token" });
    req.resume();
    return reply(401, { error: "unauthorized" });
  }
  if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) { req.resume(); return reply(415, { error: "application/json required" }); }
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) { req.resume(); return reply(413, { error: "payload too large" }); }

  let size = 0; const chunks = [];
  req.on("data", (c) => {
    if (size > MAX_BODY) return;
    size += c.length;
    if (size > MAX_BODY) {
      res.setHeader("Connection", "close");
      reply(413, { error: "payload too large" });
    } else chunks.push(c);
  });
  req.on("end", () => {
    if (size > MAX_BODY) return;
    let payload;
    try { payload = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(400, { error: "invalid JSON" }); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return reply(400, { error: "JSON object required" });
    const decision = relevance(payload);
    const summary = { event: clean(payload.event), model: clean(payload.model), documentId: clean(payload.entry?.documentId), slug: clean(payload.entry?.slug) };
    if (!decision.build) { log("ignored", { ...summary, reason: decision.reason }); return reply(202, { accepted: false, reason: decision.reason }); }
    log("accepted", summary);
    enqueue(`${summary.event} ${summary.model}${summary.slug ? ` ${summary.slug}` : ""}`);
    reply(202, { accepted: true, running: state.running, debounceSeconds: Math.round(DEBOUNCE_MS / 1000) });
  });
});
server.requestTimeout = 10_000;
server.headersTimeout = 5_000;
server.maxHeadersCount = 50;
server.listen(PORT, HOST, () => {
  try { chmodSync(LOG_DIR, 0o750); } catch { /* not supported on this platform */ }
  log("listening", { host: HOST, port: PORT, allowedSources: sourceSetting, models: [...MODELS], debounceMs: DEBOUNCE_MS, maxAttempts: MAX_ATTEMPTS });
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { log("stopping", { signal, buildRunning: state.running }); server.close(); process.exit(0); });
