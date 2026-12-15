// Usage: node scripts/prerender/deployment-load.mjs <loopback URL> <stop file> <report JSON>
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const [base, stopFile, reportFile] = process.argv.slice(2);
if (!base || !stopFile || !reportFile || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) {
  throw new Error("Expected a loopback URL, a stop file and a report file");
}
const pages = ["/", "/software", "/software/rakiza-erp-system", "/commerce"];
const durations = [];
const status = {};
const releaseProbeStatus = {};
let releaseProbeErrors = 0;
const releaseIdentities = new Set();
const results = { requests: 0, initialConnectionFailures: 0, initialHttpErrors: 0, retried: 0, finalFailures: 0, missingAssets: 0 };
async function request(path, asset = false) {
  const started = performance.now();
  results.requests++;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) results.retried++;
      try {
        const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(15_000), redirect: "manual" });
        status[response.status] = (status[response.status] ?? 0) + 1;
        const body = await response.text();
        const contentType = response.headers.get("content-type") ?? "";
        const validType = !asset || (path.endsWith(".js") ? /javascript/.test(contentType) : /text\/css/.test(contentType));
        if (response.status === 200 && validType) return body;
        if (!attempt) results.initialHttpErrors++;
        break;
      } catch {
        if (!attempt) results.initialConnectionFailures++;
      }
    }
    results.finalFailures++;
    if (asset) results.missingAssets++;
    return "";
  } finally {
    durations.push(performance.now() - started);
  }
}
async function visitor(offset) {
  for (let n = offset; !existsSync(stopFile); n++) {
    const body = await request(pages[n % pages.length]);
    const assets = new Set([...body.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]));
    await Promise.all([...assets].map((asset) => request(asset, true)));
    if (n % 8 === 0) {
      // The rebuild writes the marker after the container starts serving.
      // Measure this diagnostic separately from pages and assets.
      try {
        const probe = await fetch(new URL("/alphabeta-release.txt", base), { signal: AbortSignal.timeout(2_000), redirect: "manual" });
        releaseProbeStatus[probe.status] = (releaseProbeStatus[probe.status] ?? 0) + 1;
        const marker = await probe.text();
        if (probe.ok && /^(sha256:[a-f0-9]{64}|hold-[a-f0-9-]{36})\s*$/.test(marker)) releaseIdentities.add(marker.trim());
      } catch {
        releaseProbeErrors++;
      }
    }
    await setTimeout(75);
  }
}
await Promise.all(pages.map((_, i) => visitor(i)));
durations.sort((a, b) => a - b);
const percentile = (p) => durations.length ? Math.round(durations[Math.ceil(p * durations.length) - 1]) : null;
const report = { ...results, status, p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
  maxMs: percentile(1), releaseProbeStatus, releaseProbeErrors, releaseIdentities: [...releaseIdentities] };
await writeFile(reportFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
