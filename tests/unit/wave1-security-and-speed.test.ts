import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { getUser, getAal, listFactors, rpc, setCookieSpy } = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null as { email?: string } | null }, error: null })),
  getAal: vi.fn(async () => ({ data: { currentLevel: "aal2" }, error: null })),
  listFactors: vi.fn(async () => ({ data: { totp: [] }, error: null })),
  rpc: vi.fn(async () => ({ data: false, error: null })),
  setCookieSpy: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    opts?: { cookies?: { setAll?: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void } },
  ) => ({
    auth: {
      getUser: async () => {
        if (setCookieSpy.mock.calls.length === 0 && opts?.cookies?.setAll) {
          opts.cookies.setAll([
            { name: "sb-qpomuthjhpjivauuvjso-auth-token", value: "tok", options: { path: "/" } },
          ]);
          setCookieSpy("called");
        }
        return getUser();
      },
      mfa: {
        getAuthenticatorAssuranceLevel: getAal,
        listFactors,
      },
    },
    rpc,
  }),
}));

import nextConfig from "../../next.config";
import HomeLoading from "../../src/app/(home)/loading";
import { middleware } from "../../src/middleware";

afterEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: null }, error: null });
  setCookieSpy.mockReset();
  vi.unstubAllEnvs();
});

describe("Wave 1 security headers and HTTPS redirect", () => {
  it("redirects plain http:// to https:// on deployed hosts", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    const req = new NextRequest("http://myticket-staging.theouterspacegh.workers.dev/events?city=Accra");
    const res = await middleware(req);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("https://myticket-staging.theouterspacegh.workers.dev/events?city=Accra");
  });

  it("does not redirect localhost http:// requests", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    const req = new NextRequest("http://localhost:3100/events");
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("strict-transport-security")).toBeNull();
  });

  it("sets HSTS, CSP, and Permissions-Policy on HTTPS HTML responses and admin API 404 JSON responses", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", "myticket.cloudflareaccess.com");
    vi.stubEnv("CF_ACCESS_AUD", "admin-audience");

    const htmlRes = await middleware(
      new NextRequest("https://myticket-staging.theouterspacegh.workers.dev/events"),
    );
    expect(htmlRes.headers.get("strict-transport-security")).toContain("max-age=");
    expect(htmlRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(htmlRes.headers.get("permissions-policy")).toContain("camera=(self)");

    const admin404 = await middleware(
      new NextRequest("https://myticket-staging.theouterspacegh.workers.dev/api/admin/payout-release"),
    );
    expect(admin404.status).toBe(404);
    expect(admin404.headers.get("strict-transport-security")).toContain("max-age=");
    expect(admin404.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(admin404.headers.get("permissions-policy")).toContain("camera=(self)");
  });

  it("marks Supabase session cookies Secure on HTTPS requests", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    const res = await middleware(
      new NextRequest("https://myticket-staging.theouterspacegh.workers.dev/", {
        headers: { cookie: "sb-qpomuthjhpjivauuvjso-auth-token=old" },
      }),
    );
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("sb-qpomuthjhpjivauuvjso-auth-token=tok");
    expect(setCookie.toLowerCase()).toContain("secure");
  });
});

describe("Wave 1 speed and Worker stability", () => {
  function sessionCookie(secondsLeft: number | undefined, chunked = false, expiresAt?: number): string {
    const name = "sb-qpomuthjhpjivauuvjso-auth-token";
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(JSON.stringify(secondsLeft === undefined ? {} : { exp: now + secondsLeft })).toString("base64url");
    const value = "base64-" + Buffer.from(JSON.stringify({
      access_token: `e30.${payload}.signature`,
      refresh_token: "refresh",
      ...(expiresAt === undefined ? {} : { expires_at: expiresAt }),
      user: { id: "u1", name: "Kwamé" },
    })).toString("base64url");
    if (!chunked) return `${name}=${value}`;
    const mid = Math.floor(value.length / 2);
    return `${name}.1=${value.slice(mid)}; ${name}.0=${value.slice(0, mid)}`;
  }

  async function prefetch(cookie?: string, prefetchHeaders: Record<string, string> = { "next-router-prefetch": "1" }, path = "/e/highlife-sundays-live") {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    return middleware(new NextRequest(`https://myticket-staging.theouterspacegh.workers.dev${path}`, {
      headers: { ...prefetchHeaders, ...(cookie ? { cookie } : {}) },
    }));
  }

  it.each([false, true])("skips Auth refresh on prefetch when the access token is valid for more than 5 minutes (chunked: %s)", async (chunked) => {
    await prefetch(sessionCookie(3600, chunked));
    expect(getUser).not.toHaveBeenCalled();
  });

  it.each([
    { label: "expired", seconds: -60, chunked: false },
    { label: "expired and chunked", seconds: -60, chunked: true },
    { label: "expiring soon", seconds: 120, chunked: false },
    { label: "exactly 5 minutes left", seconds: 300, chunked: false },
    { label: "missing exp", seconds: undefined, chunked: false },
  ])("refreshes and persists the session on prefetch when the token is $label", async ({ seconds, chunked }) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-30T04:00:00Z"));
      const res = await prefetch(sessionCookie(seconds, chunked));
      expect(getUser).toHaveBeenCalledTimes(1);
      expect(res.headers.get("set-cookie")).toContain("sb-qpomuthjhpjivauuvjso-auth-token=tok");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    "sb-qpomuthjhpjivauuvjso-auth-token=old",
    "sb-qpomuthjhpjivauuvjso-auth-token=base64-!!!",
    "sb-qpomuthjhpjivauuvjso-auth-token.1=partial",
  ])("refreshes on prefetch when the session cookie is malformed: %s", async (cookie) => {
    await prefetch(cookie);
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("refreshes when the stored session expiry is sooner than the JWT expiry", async () => {
    await prefetch(sessionCookie(3600, false, Math.floor(Date.now() / 1000) - 10));
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("does not call Auth on signed-out prefetches", async () => {
    await prefetch();
    expect(getUser).not.toHaveBeenCalled();
  });

  it("refreshes expired sessions for browser prefetch hints", async () => {
    await prefetch(sessionCookie(-1), { purpose: "prefetch" });
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("skips redundant middleware refresh on normal navigations when the token is fresh (>5m), and refreshes when expiring", async () => {
    await prefetch(sessionCookie(3600), {});
    expect(getUser).not.toHaveBeenCalled();

    await prefetch(sessionCookie(120), {});
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("keeps admin verification on prefetches with a fresh session", async () => {
    await prefetch(sessionCookie(3600), { "next-router-prefetch": "1" }, "/admin");
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("caches unhashed public assets for one day with stale-while-revalidate", async () => {
    const rules = await nextConfig.headers?.();
    for (const source of ["/home/:path*", "/fonts/:path*", "/posters/:path*"]) {
      expect(rules?.find((rule) => rule.source === source)?.headers).toEqual([
        { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
      ]);
    }
  });

  it("does not call getUser twice on /admin requests", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("ADMIN_ALLOWLIST_EMAILS", "admin@example.com");
    getUser.mockResolvedValue({ data: { user: { email: "admin@example.com" } }, error: null });

    await middleware(
      new NextRequest("https://myticket-staging.theouterspacegh.workers.dev/admin", {
        headers: { cookie: "sb-qpomuthjhpjivauuvjso-auth-token=old" },
      }),
    );
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("configures client Router Cache staleTimes.dynamic >= 30 and removes Loading events text from home loading.tsx", () => {
    expect(nextConfig.experimental?.staleTimes?.dynamic).toBeGreaterThanOrEqual(30);
    const tree = JSON.stringify(HomeLoading());
    // Only a screen-reader label may announce loading; nothing visible flashes.
    expect(tree).toContain('"className":"br-sr","children":"Loading events"');
    expect(tree.replace('"className":"br-sr","children":"Loading events"', "")).not.toContain("Loading events");
  });
});
