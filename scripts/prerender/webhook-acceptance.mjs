// Local Linux HTTP acceptance. The test command completes without Docker.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const listener = fileURLToPath(new URL("../../deployment/rebuild/webhook-listener.mjs", import.meta.url));
const dir = await mkdtemp(join(tmpdir(), "ab-webhook-"));
const secretFile = join(dir, "secret.txt");
const logDir = join(dir, "logs");
const token = randomBytes(32).toString("hex");
await writeFile(secretFile, token, { mode: 0o600 });
await writeFile(join(dir, "worker.mjs"), 'await new Promise((resolve) => setTimeout(resolve, 250));');
const reserved = createServer();
await new Promise((resolve) => reserved.listen(0, "127.0.0.1", resolve));
const port = reserved.address().port;
await new Promise((resolve) => reserved.close(resolve));
const env = {
  ...process.env, REBUILD_WEBHOOK_SECRET_FILE: secretFile, REBUILD_LISTEN_PORT: String(port),
  REBUILD_LISTEN_HOST: "127.0.0.1", REBUILD_ALLOWED_SOURCES: "127.0.0.1",
  REBUILD_DEBOUNCE_MS: "4000", REBUILD_MAX_ATTEMPTS: "1", REBUILD_MAX_WAIT_MS: "4000",
  REBUILD_WORKDIR: dir, REBUILD_LOG_DIR: logDir, REBUILD_COMMAND: `${process.execPath} worker.mjs`,
};
for (const overrides of [
  { REBUILD_LISTEN_HOST: "0.0.0.0" }, { REBUILD_LISTEN_HOST: "8.8.8.8" }, { REBUILD_LISTEN_HOST: "::" },
  { REBUILD_ALLOWED_SOURCES: "127.0.0.0/33" }, { REBUILD_ALLOWED_SOURCES: "127.0.0.1/8" },
  { REBUILD_ALLOWED_SOURCES: "127.0.0.0/8/32" }, { REBUILD_ALLOWED_SOURCES: "0.0.0.0/0" },
]) {
  const result = spawnSync(process.execPath, [listener], { env: { ...env, ...overrides }, timeout: 5000 });
  assert.equal(result.status, 2, JSON.stringify(overrides));
}
const base = `http://127.0.0.1:${port}`;
const health = () => fetch(base + "/healthz");
const child = spawn(process.execPath, [listener], { env, stdio: "ignore" });
const stopped = new Promise((resolve) => child.once("close", resolve));
const post = (body, provided = token, type = "application/json") => fetch(base + "/hooks/strapi", {
  method: "POST", body, headers: { "content-type": type, "x-rebuild-token": provided },
});
function rawRequest(payload, localAddress, timeout) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: "127.0.0.1", port, localAddress });
    socket.setTimeout(timeout, () => socket.destroy(new Error("raw HTTP request timed out")));
    socket.on("error", reject);
    socket.on("connect", () => socket.write(payload));
    socket.once("data", (chunk) => { resolve(String(chunk)); socket.destroy(); });
  });
}
const event = JSON.stringify({ event: "entry.publish", model: "software-product", entry: { slug: "fixture" } });
try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (await health().then((r) => r.ok, () => false)) { ready = true; break; }
    await setTimeout(100);
  }
  assert(ready);
  assert.equal((await post(event, "wrong")).status, 401);
  assert.equal((await post(event, token, "text/plain")).status, 415);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post(" ".repeat(1024 * 1024 + 1))).status, 413);
  const sourceDenied = await rawRequest("GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n", "127.0.0.2", 3000);
  assert.match(sourceDenied, /^HTTP\/1\.1 403 /);
  const incomplete = await rawRequest(
    `POST /hooks/strapi HTTP/1.1\r\nHost: localhost\r\nX-Rebuild-Token: ${token}\r\nContent-Type: application/json\r\nContent-Length: 10\r\n\r\n{`,
    "127.0.0.1", 15000,
  );
  assert.match(incomplete, /^HTTP\/1\.1 408 /);
  assert.equal((await (await post('{"event":"trigger-test"}')).json()).accepted, false);
  assert.equal((await (await post(event.replace("entry.publish", "entry.unknown"))).json()).accepted, false);
  for (const model of ["page", "navigation-header", "navigation-footer", "site-setting", "office", "industry"]) {
    const payload = { event: "entry.update", model, entry: { publishedAt: new Date().toISOString() } };
    assert.equal((await (await post(JSON.stringify(payload))).json()).accepted, true, model);
  }
  const submission = { event: "entry.create", model: "contact-submission", entry: {} };
  assert.equal((await (await post(JSON.stringify(submission))).json()).accepted, false);
  for (const action of ["create", "update", "publish", "unpublish", "delete"]) {
    const payload = { event: `entry.${action}`, model: "software-product", entry: { publishedAt: new Date().toISOString() } };
    if (action === "create" || action === "update") {
      const draft = { ...payload, entry: { publishedAt: null } };
      assert.equal((await (await post(JSON.stringify(draft))).json()).accepted, false);
    }
    assert.equal((await (await post(JSON.stringify(payload))).json()).accepted, true);
  }
  for (let i = 0; i < 65; i++) assert.equal((await post(event)).status, 202);
  assert.equal((await (await health()).json()).queued, 50);
  let state;
  for (let i = 0; i < 80; i++) {
    state = await (await health()).json();
    if (state.lastRun && !state.running) break;
    await setTimeout(100);
  }
  assert.equal(state.lastRun?.exitCode, 0);
  assert.equal((await readdir(logDir)).filter((name) => name.startsWith("run-")).length, 1);
  for (let i = 0; i < 9; i++) assert.equal((await post(event, "wrong")).status, 401);
  assert.equal((await post(event, "wrong")).status, 429);
  const file = join(logDir, "rebuild.jsonl");
  assert(!(await readFile(file, "utf8")).includes(token));
  if (process.platform === "linux") {
    assert.equal((await stat(secretFile)).mode & 0o777, 0o600);
    assert.equal((await stat(logDir)).mode & 0o777, 0o750);
    assert.equal((await stat(file)).mode & 0o777, 0o640);
  }
  console.log("PASS private binding, CIDRs, authentication, content/size, coalescing cap, throttling and log modes");
} finally {
  child.kill();
  await stopped;
  await unlink(secretFile);
}
