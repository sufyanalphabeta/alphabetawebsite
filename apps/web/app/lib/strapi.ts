import type { StrapiListResponse, StrapiSingleResponse } from "./types";

const BASE_URL = import.meta.env.VITE_STRAPI_URL ?? "http://localhost:1337";
const normalizedBaseUrl = BASE_URL.replace(/\/$/, "");

// Build-time pre-rendering may read the CMS through an internal address
// (PRERENDER_CMS_URL, e.g. http://cms:1337). It exists only in the server
// bundle (import.meta.env.SSR); browser bundles and all media URLs always use
// the public VITE_STRAPI_URL, so internal addresses never reach visitors.
const serverCmsUrl = import.meta.env.SSR
  ? (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PRERENDER_CMS_URL
  : undefined;
const apiBaseUrl = (serverCmsUrl || BASE_URL).replace(/\/$/, "");

// All content is served via Strapi public permissions — no API token needed in the browser.
// See apps/cms/src/bootstrap/permissions.ts for the full public-read permission list.
const pendingReads = new Map<string, Promise<unknown>>();
const lastGood = new Map<string, { value: unknown; storedAt: number }>();
const buildReads = new Map<string, Promise<unknown>>();
const renderReads = new Map<string, unknown>();
let hydrationReads: Map<string, unknown> | undefined;

export function beginCmsHydration(entries: [string, unknown][]) {
  hydrationReads = new Map(entries);
}

export function endCmsHydration() {
  hydrationReads = undefined;
}

export function takeRenderCmsReads(): [string, unknown][] {
  const entries = [...renderReads.entries()];
  renderReads.clear();
  return entries;
}

async function fetchStrapi<T>(
  endpoint: string,
  collection: boolean,
  params?: Record<string, string>,
): Promise<T> {
  const url = new URL(`${apiBaseUrl}/api/${endpoint}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }

  const requestKey = url.pathname + url.search;
  if (import.meta.env.SSR) {
    let pending = buildReads.get(requestKey);
    if (!pending) {
      pending = readStrapi<T>(url, collection);
      buildReads.set(requestKey, pending);
    }
    const value = await pending as T;
    renderReads.set(requestKey, value);
    return value;
  }

  const key = url.toString();
  if (hydrationReads?.has(requestKey)) {
    const value = hydrationReads.get(requestKey) as T;
    rememberRead(key, value);
    return value;
  }
  const existing = pendingReads.get(key);
  if (existing) return existing as Promise<T>;
  const request = readStrapi<T>(url, collection).then((value) => {
    rememberRead(key, value);
    return value;
  }).catch((error: unknown) => {
    const previous = lastGood.get(key);
    if (previous && Date.now() - previous.storedAt < 300_000 &&
      (!(error instanceof CmsStatusError) || error.status === 429 || error.status >= 500)) {
      return previous.value as T;
    }
    throw error;
  }).finally(() => {
    pendingReads.delete(key);
  });
  pendingReads.set(key, request);
  return request;
}

function rememberRead(key: string, value: unknown) {
  lastGood.delete(key);
  lastGood.set(key, { value, storedAt: Date.now() });
  if (lastGood.size > 128) {
    const oldest = lastGood.keys().next().value;
    if (oldest) lastGood.delete(oldest);
  }
}

class CmsStatusError extends Error {
  constructor(readonly status: number, path: string) {
    super(`Strapi ${status}: ${path}`);
  }
}

async function readStrapi<T>(url: URL, collection: boolean): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url.toString(), { signal: AbortSignal.timeout(8_000) });
  } catch (error) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, `network: ${(error as Error).message}`);
    throw error;
  }

  const body = await res.json().catch(() => null);
  if (!collection && res.status === 404 && body?.data === null &&
    body.error?.name === "NotFoundError" && body.error?.status === 404) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, null);
    return { data: null, meta: {} } as T;
  }
  if (!res.ok) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, `HTTP ${res.status}`);
    throw new CmsStatusError(res.status, url.pathname);
  }

  const isRecord = (value: unknown) => value !== null && typeof value === "object" &&
    !Array.isArray(value) && typeof (value as { id?: unknown }).id === "number";
  const valid = collection ? Array.isArray(body?.data) && body.data.every(isRecord)
    : body?.data === null || isRecord(body?.data);
  if (!valid) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, "invalid CMS response");
    throw new Error(`Invalid Strapi response: ${url.pathname}`);
  }
  if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, null);
  return body as T;
}

export function getCollection<T>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<StrapiListResponse<T>> {
  return fetchStrapi<StrapiListResponse<T>>(endpoint, true, params);
}

export function getSingle<T>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<StrapiSingleResponse<T>> {
  return fetchStrapi<StrapiSingleResponse<T>>(endpoint, false, params);
}

export async function createEntry<T>(
  endpoint: string,
  data: Record<string, unknown>,
): Promise<T> {
  const url = new URL(`${normalizedBaseUrl}/api/${endpoint}`);
  const res = await fetch(url.toString(), {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  });
  if (!res.ok) {
    throw new Error(`Strapi ${res.status}: ${url.pathname}`);
  }
  return res.json() as Promise<T>;
}

/** Resolve a Strapi media URL (local provider returns relative /uploads/… paths). */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return new URL(`${normalizedBaseUrl}${url.startsWith("/") ? url : `/${url}`}`).toString();
}

/** Build-time only: CMS requests made while pre-rendering a page, with their
 *  failure (null when the request succeeded). Lets the build refuse pages whose
 *  optional sections silently fell back after a CMS error. */
export interface PrerenderFetch { path: string; error: string | null }
const prerenderFetches: PrerenderFetch[] = [];
function recordPrerenderFetch(path: string, error: string | null) { prerenderFetches.push({ path, error }); }
export function takePrerenderFetches(): PrerenderFetch[] { return prerenderFetches.splice(0); }
