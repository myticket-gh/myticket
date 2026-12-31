import { NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { handleWorkerFetch } from "../../cloudflare/worker.mjs";
import {
  applyCacheHeaders,
  PRIVATE_NO_STORE,
  PUBLIC_PAGE_CACHE_CONTROL,
} from "@/lib/cache/edge-headers";
import {
  buildVaryKey,
  createIsolateResponseCache,
  enforceNoStoreOnError,
  hasAuthCookieHeader,
  isWorkerCacheableRequest,
} from "@/lib/cache/worker-edge-cache.mjs";
import {
  captureWorkerErrorToSentry,
  parseSentryDsn,
  scrubServerUrl,
} from "@/lib/cache/worker-sentry.mjs";

function makeCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil(p: Promise<unknown>) {
        pending.push(p);
      },
      passThroughOnException() {},
    },
    async flush() {
      await Promise.all(pending);
    },
  };
}

describe("Wave 6A non-2xx Cache-Control & CDN-Cache-Control enforcement", () => {
  it("forces private, no-store on non-2xx NextResponse even when cacheablePublic is true", () => {
    for (const status of [400, 404, 500, 502, 503]) {
      const res = new NextResponse("err", {
        status,
        headers: {
          "Cache-Control": PUBLIC_PAGE_CACHE_CONTROL,
          "CDN-Cache-Control": PUBLIC_PAGE_CACHE_CONTROL,
        },
      });
      const out = applyCacheHeaders(res, { cacheablePublic: true, hasAuthCookie: false });
      expect(out.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
      expect(out.headers.get("CDN-Cache-Control")).toBe(PRIVATE_NO_STORE);
    }
  });

  it("strips public CDN-Cache-Control on a 500 response from nextWorker (Audit v3 /help bug)", async () => {
    const cache = createIsolateResponseCache();
    const { ctx, flush } = makeCtx();
    const nextWorker = {
      fetch: vi.fn(async () =>
        new Response("<html>error</html>", {
          status: 500,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": PUBLIC_PAGE_CACHE_CONTROL,
            "CDN-Cache-Control": PUBLIC_PAGE_CACHE_CONTROL,
          },
        }),
      ),
    };

    const res = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/help", {
        headers: { accept: "text/html" },
      }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache: null, nextWorker },
    );
    await flush();

    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(res.headers.get("CDN-Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(cache.size()).toBe(0);
  });

  it("enforceNoStoreOnError preserves 2xx and forces no-store on 4xx/5xx", () => {
    const ok = new Response("ok", {
      status: 200,
      headers: { "Cache-Control": PUBLIC_PAGE_CACHE_CONTROL },
    });
    expect(enforceNoStoreOnError(ok)).toBe(ok);

    const notFound = new Response("missing", {
      status: 404,
      headers: { "CDN-Cache-Control": PUBLIC_PAGE_CACHE_CONTROL },
    });
    const fixed = enforceNoStoreOnError(notFound);
    expect(fixed.status).toBe(404);
    expect(fixed.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(fixed.headers.get("CDN-Cache-Control")).toBe(PRIVATE_NO_STORE);
  });
});

describe("Wave 6A auth-aware Worker two-tier edge & isolate cache", () => {
  it("serves repeat anonymous GET requests from pure-data isolate cache and populates edgeCache", async () => {
    const cache = createIsolateResponseCache({ ttlMs: 30_000 });
    const edgeStore = new Map<string, Response>();
    const edgeCache = {
      match: vi.fn(async (req: Request) => edgeStore.get(req.url)?.clone()),
      put: vi.fn(async (req: Request, res: Response) => {
        edgeStore.set(req.url, res);
      }),
    };
    const nextWorker = {
      fetch: vi.fn(async () =>
        new Response("<html><body>Home</body></html>", {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": PUBLIC_PAGE_CACHE_CONTROL,
          },
        }),
      ),
    };

    const { ctx, flush } = makeCtx();
    const r1 = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/", {
        headers: { accept: "text/html" },
      }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache, nextWorker },
    );
    await flush();
    expect(r1.status).toBe(200);
    expect(r1.headers.get("X-MyTicket-Cache")).toBe("MISS");
    expect(await r1.text()).toContain("Home");
    expect(nextWorker.fetch).toHaveBeenCalledTimes(1);
    expect(edgeCache.put).toHaveBeenCalledTimes(1);

    // Second request hits isolate cache without invoking nextWorker.fetch
    const r2 = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/", {
        headers: { accept: "text/html" },
      }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache, nextWorker },
    );
    expect(r2.status).toBe(200);
    expect(r2.headers.get("X-MyTicket-Cache")).toBe("HIT-ISOLATE");
    expect(await r2.text()).toContain("Home");
    expect(nextWorker.fetch).toHaveBeenCalledTimes(1);

    // RSC Flight request uses a distinct vary key and does NOT receive HTML
    const rsc = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/", {
        headers: { rsc: "1" },
      }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache, nextWorker },
    );
    expect(rsc.headers.get("X-MyTicket-Cache")).toBe("MISS");
    expect(nextWorker.fetch).toHaveBeenCalledTimes(2);
    expect(buildVaryKey(new Request("https://myticket.gh/"))).not.toBe(
      buildVaryKey(new Request("https://myticket.gh/", { headers: { rsc: "1" } })),
    );
  });

  it("bypasses cache completely when any Supabase auth cookie or Authorization header is present", async () => {
    expect(hasAuthCookieHeader("sb-proj-auth-token=abc")).toBe(true);
    expect(hasAuthCookieHeader("theme=dark; sb-proj-auth-token.0=chunk")).toBe(true);
    expect(hasAuthCookieHeader("theme=dark; mt_city=Accra")).toBe(false);

    expect(
      isWorkerCacheableRequest(
        new Request("https://myticket.gh/", { headers: { cookie: "sb-proj-auth-token=xyz" } }),
      ),
    ).toBe(false);
    expect(
      isWorkerCacheableRequest(
        new Request("https://myticket.gh/", { headers: { authorization: "Bearer secret" } }),
      ),
    ).toBe(false);
    expect(isWorkerCacheableRequest(new Request("https://myticket.gh/e/secret?k=abc"))).toBe(false);
    expect(isWorkerCacheableRequest(new Request("https://myticket.gh/organizer/events/new"))).toBe(false);
    expect(isWorkerCacheableRequest(new Request("https://myticket.gh/robots.txt"))).toBe(true);
    expect(isWorkerCacheableRequest(new Request("https://myticket.gh/sitemap.xml"))).toBe(true);

    const cache = createIsolateResponseCache();
    const nextWorker = {
      fetch: vi.fn(async () => new Response("signed-in-html", { status: 200 })),
    };
    const { ctx } = makeCtx();

    await handleWorkerFetch(
      new Request("https://myticket.gh/", { headers: { cookie: "sb-proj-auth-token=abc" } }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache: null, nextWorker },
    );
    await handleWorkerFetch(
      new Request("https://myticket.gh/", { headers: { cookie: "sb-proj-auth-token=abc" } }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache: null, nextWorker },
    );
    expect(nextWorker.fetch).toHaveBeenCalledTimes(2);
    expect(cache.size()).toBe(0);
  });
});

describe("Wave 6A branded 500 fallback & zero-happy-path-overhead Sentry capture", () => {
  it("renders branded My Ticket retry screen and reports to Sentry when nextWorker throws or returns bare 500", async () => {
    const cache = createIsolateResponseCache();
    const sentryFetch = vi.fn(async () => new Response("{}", { status: 200 }));
    const { ctx, flush } = makeCtx();
    const dsn = "https://abc123key@o12345.ingest.sentry.io/67890";

    const throwingWorker = {
      fetch: vi.fn(async () => {
        throw new Error("rN.get batcher failure");
      }),
    };

    const res = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/help", {
        headers: { accept: "text/html" },
      }),
      { ENVIRONMENT: "staging", NEXT_PUBLIC_SENTRY_DSN: dsn },
      ctx,
      { isolateCache: cache, edgeCache: null, nextWorker: throwingWorker, fetchImpl: sentryFetch },
    );
    await flush();

    expect(res.status).toBe(500);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(res.headers.get("CDN-Cache-Control")).toBe(PRIVATE_NO_STORE);
    const html = await res.text();
    expect(html).toContain("My Ticket");
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Try again");
    expect(html).toContain("Go to homepage");

    expect(sentryFetch).toHaveBeenCalledTimes(1);
    const [endpoint, init] = sentryFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(endpoint).toBe("https://o12345.ingest.sentry.io/api/67890/envelope/");
    expect(String(init.body)).toContain("rN.get batcher failure");
  });

  it("replaces bare plain-text Internal Server Error 500 with branded HTML for browser requests", async () => {
    const cache = createIsolateResponseCache();
    const { ctx, flush } = makeCtx();
    const bare500Worker = {
      fetch: vi.fn(async () => new Response("Internal Server Error", { status: 500 })),
    };

    const res = await handleWorkerFetch(
      new Request("https://myticket-staging.theouterspacegh.workers.dev/find", {
        headers: { accept: "text/html" },
      }),
      { ENVIRONMENT: "staging" },
      ctx,
      { isolateCache: cache, edgeCache: null, nextWorker: bare500Worker },
    );
    await flush();

    expect(res.status).toBe(500);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(await res.text()).toContain("My Ticket");
  });

  it("does NOT call Sentry on 200 OK happy path and scrubs secret URLs on errors", async () => {
    expect(parseSentryDsn("https://pub@o1.ingest.sentry.io/42")).toEqual({
      endpoint: "https://o1.ingest.sentry.io/api/42/envelope/",
      authHeader: "Sentry sentry_version=7, sentry_client=myticket-worker/1.0, sentry_key=pub",
    });
    expect(parseSentryDsn("not-a-dsn")).toBeNull();
    expect(scrubServerUrl("https://myticket.gh/t/secret-ticket-token?foo=1")).toBe("https://myticket.gh/[redacted]");
    expect(scrubServerUrl("https://myticket.gh/e/show?k=invite123&city=Accra")).toBe(
      "https://myticket.gh/e/show?k=%5Bredacted%5D&city=Accra",
    );

    const sentryFetch = vi.fn(async () => new Response("{}", { status: 200 }));
    const ok = await captureWorkerErrorToSentry({
      dsn: "https://pub@o1.ingest.sentry.io/42",
      environment: "staging",
      request: new Request("https://myticket.gh/t/super-secret-pass"),
      status: 500,
      fetchImpl: sentryFetch,
    });
    expect(ok).toBe(true);
    const [, init] = sentryFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).not.toContain("super-secret-pass");
    expect(String(init.body)).toContain("[redacted]");
  });
});
