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

async function fetchStrapi<T>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<T> {
  const url = new URL(`${apiBaseUrl}/api/${endpoint}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }

  if (import.meta.env.SSR) return readStrapi<T>(url);

  const key = url.toString();
  const existing = pendingReads.get(key);
  if (existing) return existing as Promise<T>;
  const request = readStrapi<T>(url);
  pendingReads.set(key, request);
  try {
    return await request;
  } finally {
    pendingReads.delete(key);
  }
}

async function readStrapi<T>(url: URL): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch (error) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, `network: ${(error as Error).message}`);
    throw error;
  }

  if (!res.ok) {
    if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, `HTTP ${res.status}`);
    throw new Error(`Strapi ${res.status}: ${url.pathname}`);
  }

  if (import.meta.env.SSR) recordPrerenderFetch(url.pathname, null);
  return res.json() as Promise<T>;
}

export function getCollection<T>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<StrapiListResponse<T>> {
  return fetchStrapi<StrapiListResponse<T>>(endpoint, params);
}

export function getSingle<T>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<StrapiSingleResponse<T>> {
  return fetchStrapi<StrapiSingleResponse<T>>(endpoint, params);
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
