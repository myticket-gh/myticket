import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

type SetAllFn = (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
type UserResult = { data: { user: { id?: string; email?: string } | null }; error: null };

const { createServerClientMock, getUser } = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
  getUser: vi.fn<(setAll?: SetAllFn) => Promise<UserResult>>(async () => ({ data: { user: null }, error: null })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => {
    createServerClientMock(...args);
    const options = args[2] as {
      cookies?: { setAll?: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void };
    };
    return {
      auth: {
        getUser: async () => getUser(options?.cookies?.setAll),
        mfa: {
          getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: "aal2" }, error: null })),
          listFactors: vi.fn(async () => ({ data: { totp: [] }, error: null })),
        },
      },
      rpc: vi.fn(async () => ({ data: false, error: null })),
    };
  },
}));

import {
  PUBLIC_PAGE_CACHE_CONTROL,
  PRIVATE_NO_STORE,
  isCacheablePublicPage,
} from "@/lib/cache/edge-headers";
import { createTtlCache } from "@/lib/cache/ttl-cache";
import { middleware } from "@/middleware";

function makeJwtCookie(expOffsetSeconds: number, refreshToken = "rt-1"): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = Buffer.from(JSON.stringify({ sub: "user-1", exp })).toString("base64url");
  const accessToken = `${header}.${payload}.sig`;
  const session = JSON.stringify({ access_token: accessToken, refresh_token: refreshToken, expires_at: exp });
  return `sb-qpomuthjhpjivauuvjso-auth-token=base64-${Buffer.from(session).toString("base64url")}`;
}

function req(url: string, init?: { cookie?: string; method?: string }): NextRequest {
  const headers: Record<string, string> = {};
  if (init?.cookie) headers.cookie = init.cookie;
  return new NextRequest(url, { method: init?.method ?? "GET", headers });
}

afterEach(() => {
  createServerClientMock.mockClear();
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: null }, error: null });
  vi.unstubAllEnvs();
});

describe("Wave 5A auth-aware edge cache rules", () => {
  it("marks signed-out public GET pages as cacheable", () => {
    for (const path of ["/", "/events", "/e/kwakus-comedy-night", "/help", "/find", "/privacy", "/terms"]) {
      const url = new URL(`https://myticket.gh${path}`);
      expect(isCacheablePublicPage("GET", url.pathname, url.searchParams, false)).toBe(true);
    }
  });

  it("never caches signed-in requests, private event keys, menu drawers, or mutations", () => {
    expect(isCacheablePublicPage("GET", "/", new URLSearchParams(), true)).toBe(false);
    expect(isCacheablePublicPage("GET", "/events", new URLSearchParams(), true)).toBe(false);
    expect(isCacheablePublicPage("GET", "/e/secret", new URLSearchParams("k=invite123"), false)).toBe(false);
    expect(isCacheablePublicPage("GET", "/", new URLSearchParams("menu=1"), false)).toBe(false);
    expect(isCacheablePublicPage("GET", "/", new URLSearchParams("loggedOut=1"), false)).toBe(false);
    expect(isCacheablePublicPage("POST", "/events", new URLSearchParams(), false)).toBe(false);
    expect(isCacheablePublicPage("GET", "/organizer", new URLSearchParams(), false)).toBe(false);
    expect(isCacheablePublicPage("GET", "/account/saved", new URLSearchParams(), false)).toBe(false);
    expect(isCacheablePublicPage("GET", "/api/checkout/hold", new URLSearchParams(), false)).toBe(false);
  });
});

describe("Wave 5A TTL single-flight cache", () => {
  it("caches fresh values, deduplicates concurrent loads, and never caches errors", async () => {
    const cache = createTtlCache<string>({ freshMs: 5000, staleMs: 10000, maxEntries: 2 });
    let calls = 0;

    // Concurrent single-flight
    const [a, b] = await Promise.all([
      cache.getOrLoad("k1", async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 15));
        return "v1";
      }),
      cache.getOrLoad("k1", async () => {
        calls++;
        return "v1-dup";
      }),
    ]);
    expect(a).toBe("v1");
    expect(b).toBe("v1");
    expect(calls).toBe(1);

    // Cached hit
    const c = await cache.getOrLoad("k1", async () => {
      calls++;
      return "v1-again";
    });
    expect(c).toBe("v1");
    expect(calls).toBe(1);

    // Errors are never cached
    await expect(
      cache.getOrLoad("err", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const recovered = await cache.getOrLoad("err", async () => "ok");
    expect(recovered).toBe("ok");

    // Eviction past maxEntries
    await cache.getOrLoad("k2", async () => "v2");
    expect(cache.size()).toBeLessThanOrEqual(2);
  });
});

describe("Wave 5A middleware CPU & concurrency fixes", () => {
  it("skips createServerClient and sets public Cache-Control for signed-out public pages", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    const res = await middleware(req("https://myticket-staging.theouterspacegh.workers.dev/events"));
    expect(createServerClientMock).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(res.headers.get("Cache-Control")).toBe(PUBLIC_PAGE_CACHE_CONTROL);
    expect(res.headers.get("CDN-Cache-Control")).toBe(PUBLIC_PAGE_CACHE_CONTROL);
  });

  it("skips middleware getUser when signed-in JWT is fresh (>5m) and enforces private no-store", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    const res = await middleware(
      req("https://myticket-staging.theouterspacegh.workers.dev/account/saved", {
        cookie: makeJwtCookie(3600),
      }),
    );
    expect(createServerClientMock).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
    expect(res.headers.get("CDN-Cache-Control")).toBe(PRIVATE_NO_STORE);
  });

  it("never sets public Cache-Control for signed-in visitors on /", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    const res = await middleware(
      req("https://myticket-staging.theouterspacegh.workers.dev/", {
        cookie: makeJwtCookie(3600),
      }),
    );
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
  });

  it("deduplicates concurrent auth refreshes for an expiring session and replays rotated cookies", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    getUser.mockImplementation(async (setAll?: (c: { name: string; value: string; options?: Record<string, unknown> }[]) => void) => {
      await new Promise((r) => setTimeout(r, 25));
      setAll?.([{ name: "sb-qpomuthjhpjivauuvjso-auth-token", value: "rotated-token", options: { path: "/" } }]);
      return { data: { user: { id: "user-1" } }, error: null };
    });

    const expiringCookie = makeJwtCookie(60, "rt-expiring");
    const [r1, r2] = await Promise.all([
      middleware(req("https://myticket-staging.theouterspacegh.workers.dev/account/saved", { cookie: expiringCookie })),
      middleware(req("https://myticket-staging.theouterspacegh.workers.dev/account/settings", { cookie: expiringCookie })),
    ]);

    expect(getUser).toHaveBeenCalledTimes(1);
    expect(r1.headers.get("set-cookie")).toContain("rotated-token");
    expect(r2.headers.get("set-cookie")).toContain("rotated-token");
    expect(r1.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
  });

  it("still enforces getUser on /admin even when the JWT is fresh", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("ADMIN_ALLOWLIST_EMAILS", "admin@myticket.gh");

    getUser.mockResolvedValue({ data: { user: { email: "admin@myticket.gh" } }, error: null });

    const res = await middleware(
      req("https://myticket-staging.theouterspacegh.workers.dev/admin", {
        cookie: makeJwtCookie(3600),
      }),
    );
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(PRIVATE_NO_STORE);
  });
});
