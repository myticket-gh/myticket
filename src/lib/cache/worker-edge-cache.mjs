export const PRIVATE_NO_STORE = "private, no-store";
export const DEFAULT_ISOLATE_TTL_MS = 30_000;
export const DEFAULT_MAX_ENTRIES = 64;
export const DEFAULT_MAX_TOTAL_BYTES = 4 * 1024 * 1024;
export const DEFAULT_MAX_ENTRY_BYTES = 512 * 1024;

const EXACT_PUBLIC_PATHS = new Set([
  "/",
  "/events",
  "/help",
  "/find",
  "/privacy",
  "/terms",
  "/refunds",
  "/pricing",
  "/contact",
  "/cookies",
  "/faqs",
  "/featured",
  "/search",
  "/tap-to-sign-in",
  "/gate-scanner",
  "/gate/example",
  "/tickets/example",
  "/robots.txt",
  "/sitemap.xml",
]);

const SINGLE_SEGMENT_PUBLIC_RE = /^\/(?:e|hosts|category)\/[^/]+\/?$/;

const VARY_REQUEST_HEADERS = [
  "rsc",
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-router-state-tree",
];

function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * Returns true if the raw Cookie header contains any Supabase auth cookie.
 */
export function hasAuthCookieHeader(cookieHeader) {
  if (!cookieHeader) return false;
  const lower = cookieHeader.toLowerCase();
  if (!lower.includes("auth-token")) return false;
  return cookieHeader.split(";").some((part) => {
    const eq = part.indexOf("=");
    const name = (eq === -1 ? part : part.slice(0, eq)).trim().toLowerCase();
    return name.includes("auth-token");
  });
}

/**
 * Strict auth-aware check for whether a Worker request may be served from
 * or stored in anonymous public edge/isolate caches.
 */
export function isWorkerCacheableRequest(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.headers.has("authorization")) return false;
  if (hasAuthCookieHeader(request.headers.get("cookie"))) return false;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  const sp = url.searchParams;
  if (sp.has("menu") || sp.has("loggedOut") || sp.has("k") || sp.has("offline")) {
    return false;
  }

  const normalized = normalizePath(url.pathname);
  if (EXACT_PUBLIC_PATHS.has(normalized)) return true;
  return SINGLE_SEGMENT_PUBLIC_RE.test(normalized);
}

/**
 * Builds a deterministic cache key string incorporating Next.js App Router
 * RSC/prefetch vary headers so HTML and Flight payloads never collide.
 */
export function buildVaryKey(request) {
  const url = new URL(request.url);
  const varyParts = VARY_REQUEST_HEADERS.map((h) => `${h}=${request.headers.get(h) ?? ""}`).join("|");
  return `${url.origin}${url.pathname}${url.search}#${varyParts}`;
}

/**
 * Builds a synthetic GET Request suitable for Cloudflare's caches.default API,
 * encoding the Next.js RSC vary headers into the cache key URL.
 */
export function buildEdgeCacheKey(request) {
  const url = new URL(request.url);
  const rsc = request.headers.get("rsc") ?? "";
  const prefetch = request.headers.get("next-router-prefetch") ?? "";
  const segPrefetch = request.headers.get("next-router-segment-prefetch") ?? "";
  const stateTree = request.headers.get("next-router-state-tree") ?? "";
  if (rsc || prefetch || segPrefetch || stateTree) {
    url.searchParams.set("__mt_rsc", rsc);
    url.searchParams.set("__mt_pf", prefetch);
    url.searchParams.set("__mt_spf", segPrefetch);
    if (stateTree) url.searchParams.set("__mt_st", stateTree.slice(0, 128));
  }
  return new Request(url.toString(), { method: "GET" });
}

/**
 * Returns true only when a downstream response is safe to store in shared
 * anonymous public caches.
 */
export function isResponseCacheable(response) {
  if (!response || response.status !== 200) return false;
  if (response.headers.has("set-cookie")) return false;
  const cc = (response.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("private") || cc.includes("no-store")) return false;
  return true;
}

/**
 * Guarantees that EVERY non-2xx response (4xx/5xx) carries
 * Cache-Control: private, no-store and CDN-Cache-Control: private, no-store.
 * Preserves the response body stream without buffering.
 */
export function enforceNoStoreOnError(response) {
  if (response.status >= 200 && response.status < 300) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", PRIVATE_NO_STORE);
  headers.set("CDN-Cache-Control", PRIVATE_NO_STORE);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Bounded, pure-data in-isolate HTTP response cache.
 * Stores ONLY ArrayBuffer bytes and header tuples (never Response, ReadableStream,
 * or shared Promise objects), eliminating cross-request I/O exceptions in workerd.
 */
export function createIsolateResponseCache(options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_ISOLATE_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const maxEntryBytes = options.maxEntryBytes ?? DEFAULT_MAX_ENTRY_BYTES;

  const entries = new Map();
  let totalBytes = 0;

  function deleteKey(key) {
    const existing = entries.get(key);
    if (!existing) return;
    totalBytes -= existing.byteLength;
    entries.delete(key);
  }

  function evictIfNeeded() {
    while (entries.size > maxEntries || totalBytes > maxTotalBytes) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      deleteKey(oldestKey);
    }
  }

  return {
    get(key, method = "GET") {
      const entry = entries.get(key);
      if (!entry) return null;
      if (Date.now() >= entry.expiresAt) {
        deleteKey(key);
        return null;
      }
      const headers = new Headers(entry.headers);
      headers.set("X-MyTicket-Cache", "HIT-ISOLATE");
      return new Response(method === "HEAD" ? null : entry.body, {
        status: entry.status,
        headers,
      });
    },

    set(key, status, headers, body) {
      const byteLength = body.byteLength;
      if (byteLength > maxEntryBytes) return false;
      deleteKey(key);
      const headerPairs = [];
      for (const [k, v] of headers.entries()) {
        const lk = k.toLowerCase();
        if (lk === "set-cookie" || lk === "x-myticket-cache" || lk === "transfer-encoding") continue;
        headerPairs.push([k, v]);
      }
      entries.set(key, {
        status,
        headers: headerPairs,
        body,
        byteLength,
        expiresAt: Date.now() + ttlMs,
      });
      totalBytes += byteLength;
      evictIfNeeded();
      return true;
    },

    clear() {
      entries.clear();
      totalBytes = 0;
    },

    size() {
      return entries.size;
    },

    bytes() {
      return totalBytes;
    },
  };
}

/**
 * Returns true if the request is a browser HTML navigation (not API, not RSC Flight).
 */
export function isHtmlNavigationRequest(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.headers.get("rsc") === "1") return false;
  try {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith("/api/")) return false;
  } catch {
    return false;
  }
  const accept = (request.headers.get("accept") || "").toLowerCase();
  return accept.includes("text/html") || accept.includes("*/*") || accept === "";
}

/**
 * Returns true when a 5xx response is a bare plain-text/empty error that should
 * be replaced with the branded My Ticket retry screen for browser HTML visitors.
 */
export function shouldUseBrandedErrorFallback(request, response) {
  if (!isHtmlNavigationRequest(request)) return false;
  if (!response) return true;
  if (response.status < 500) return false;
  const ct = (response.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("text/html")) return true;
  if (response.headers.get("content-length") === "0") return true;
  return false;
}

const BRANDED_ERROR_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Something went wrong · My Ticket</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f8f8f8;
      --card: #ffffff;
      --ink: #111111;
      --muted: #525252;
      --border: rgba(17, 17, 17, 0.1);
      --accent: #111111;
      --accent-ink: #ffffff;
      --soft: #ececec;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #151515;
        --card: #1f1f1f;
        --ink: #f5f5f5;
        --muted: #a3a3a3;
        --border: rgba(255, 255, 255, 0.12);
        --accent: #f5f5f5;
        --accent-ink: #111111;
        --soft: #2a2a2a;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    main {
      width: 100%;
      max-width: 440px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 32px 28px;
      text-align: center;
    }
    .brand {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
      margin: 0 0 12px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 24px;
      line-height: 1.2;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0 0 24px;
      font-size: 15px;
      line-height: 1.5;
      color: var(--muted);
    }
    .actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    a.btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 20px;
      border-radius: 999px;
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
      background: var(--accent);
      color: var(--accent-ink);
    }
    a.btn.soft {
      background: var(--soft);
      color: var(--ink);
    }
  </style>
</head>
<body>
  <main role="main">
    <p class="brand">My Ticket</p>
    <h1>Something went wrong</h1>
    <p>We hit a temporary snag loading this page. Please try again in a moment.</p>
    <div class="actions">
      <a class="btn" href="">Try again</a>
      <a class="btn soft" href="/">Go to homepage</a>
    </div>
  </main>
</body>
</html>`;

export function buildBrandedErrorResponse(status = 500, method = "GET") {
  const safeStatus = status >= 500 && status <= 599 ? status : 500;
  return new Response(method === "HEAD" ? null : BRANDED_ERROR_HTML, {
    status: safeStatus,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": PRIVATE_NO_STORE,
      "CDN-Cache-Control": PRIVATE_NO_STORE,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
