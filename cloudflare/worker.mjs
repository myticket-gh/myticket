// Wraps the OpenNext worker with:
// 1. Free-plan minute recovery cron
// 2. Auth-aware two-tier caching (bounded pure-data isolate cache + Cloudflare Cache API)
// 3. Strict private, no-store enforcement on all non-2xx responses
// 4. Zero-happy-path-overhead server Sentry capture + branded 500 retry fallback
import { eventLoadStatus } from "../scripts/event-load-status.mjs";
import {
  buildBrandedErrorResponse,
  buildEdgeCacheKey,
  buildVaryKey,
  createIsolateResponseCache,
  enforceNoStoreOnError,
  isResponseCacheable,
  isWorkerCacheableRequest,
  shouldUseBrandedErrorFallback,
} from "../src/lib/cache/worker-edge-cache.mjs";
import { captureWorkerErrorToSentry } from "../src/lib/cache/worker-sentry.mjs";

const isolateCache = createIsolateResponseCache();

async function loadNextWorker() {
  const mod = await import("../.open-next/worker.js");
  return mod.default;
}

function getSentryDsn(env) {
  if (!env || typeof env !== "object") return "";
  if (typeof env.SENTRY_DSN === "string" && env.SENTRY_DSN) return env.SENTRY_DSN;
  if (typeof env.NEXT_PUBLIC_SENTRY_DSN === "string" && env.NEXT_PUBLIC_SENTRY_DSN) {
    return env.NEXT_PUBLIC_SENTRY_DSN;
  }
  return "";
}

function getDefaultEdgeCache() {
  try {
    return typeof caches !== "undefined" && caches && caches.default ? caches.default : null;
  } catch {
    return null;
  }
}

export async function runMinute(env, nextWorker) {
  const worker = nextWorker ?? (await loadNextWorker());
  const secret = env && typeof env.CRON_SECRET === "string" ? env.CRON_SECRET : "";
  const request = new Request("https://myticket.internal/api/internal/minute-worker", {
    method: "POST",
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
  const response = await worker.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
  if (!response || !response.ok) {
    const status = response && typeof response.status === "number" ? response.status : "unknown";
    throw new Error("minute-worker failed with status " + status);
  }
}

export async function handleWorkerFetch(request, env, ctx, deps = {}) {
  const cache = deps.isolateCache ?? isolateCache;
  const edgeCache = deps.edgeCache !== undefined ? deps.edgeCache : getDefaultEdgeCache();
  const sentryDsn = getSentryDsn(env);
  const environment = (env && typeof env.ENVIRONMENT === "string" && env.ENVIRONMENT) || "staging";
  const cacheable = isWorkerCacheableRequest(request);
  const varyKey = cacheable ? buildVaryKey(request) : "";
  const edgeKey = cacheable && edgeCache ? buildEdgeCacheKey(request) : null;

  if (cacheable) {
    // Tier 1: Bounded pure-data in-isolate cache (<0.5ms CPU, works on workers.dev & custom domains).
    const isolateHit = cache.get(varyKey, request.method);
    if (isolateHit) return isolateHit;

    // Tier 2: Cloudflare PoP Cache API (active on custom domains; safe no-op on workers.dev).
    if (edgeCache && edgeKey) {
      try {
        const edgeHit = await edgeCache.match(edgeKey);
        if (edgeHit && edgeHit.status === 200) {
          const headers = new Headers(edgeHit.headers);
          headers.set("X-MyTicket-Cache", "HIT-EDGE");
          if (request.method === "HEAD") {
            await edgeHit.body?.cancel?.();
            return new Response(null, { status: 200, headers });
          }
          const body = await edgeHit.arrayBuffer();
          cache.set(varyKey, 200, headers, body);
          return new Response(body, { status: 200, headers });
        }
      } catch {
        /* Cache API unavailable — proceed to origin render. */
      }
    }
  }

  let response;
  try {
    const nextWorker = deps.nextWorker ?? (await loadNextWorker());
    const rawResponse = await nextWorker.fetch(request, env, ctx);
    response = await eventLoadStatus(request, rawResponse);
  } catch (error) {
    if (sentryDsn && ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(
        captureWorkerErrorToSentry({
          dsn: sentryDsn,
          environment,
          request,
          error,
          status: 500,
          fetchImpl: deps.fetchImpl,
        }),
      );
    }
    if (shouldUseBrandedErrorFallback(request, null)) {
      return buildBrandedErrorResponse(500, request.method);
    }
    return new Response("Internal Server Error", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "private, no-store",
        "CDN-Cache-Control": "private, no-store",
      },
    });
  }

  // Enforce private, no-store on EVERY non-2xx response (4xx/5xx).
  if (response.status < 200 || response.status >= 300) {
    if (response.status >= 500 && sentryDsn && ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(
        captureWorkerErrorToSentry({
          dsn: sentryDsn,
          environment,
          request,
          status: response.status,
          fetchImpl: deps.fetchImpl,
        }),
      );
    }
    if (shouldUseBrandedErrorFallback(request, response)) {
      await response.body?.cancel?.();
      return buildBrandedErrorResponse(response.status, request.method);
    }
    return enforceNoStoreOnError(response);
  }

  // Populate caches on anonymous 200 OK public GET responses.
  if (cacheable && request.method === "GET" && isResponseCacheable(response)) {
    const body = await response.arrayBuffer();
    const headers = new Headers(response.headers);
    cache.set(varyKey, response.status, headers, body);

    if (edgeCache && edgeKey && ctx && typeof ctx.waitUntil === "function") {
      const edgeHeaders = new Headers(headers);
      ctx.waitUntil(
        Promise.resolve(edgeCache.put(edgeKey, new Response(body, { status: response.status, headers: edgeHeaders }))).catch(
          () => undefined,
        ),
      );
    }

    headers.set("X-MyTicket-Cache", "MISS");
    return new Response(body, { status: response.status, headers });
  }

  return response;
}

export default {
  async fetch(request, env, ctx) {
    return handleWorkerFetch(request, env, ctx);
  },
  scheduled(_event, env, ctx) {
    ctx.waitUntil(runMinute(env));
  },
};
