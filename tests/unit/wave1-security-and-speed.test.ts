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
  it("skips redundant Auth refresh on Next.js RSC prefetch requests", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    await middleware(
      new NextRequest("https://myticket-staging.theouterspacegh.workers.dev/e/highlife-sundays-live", {
        headers: {
          cookie: "sb-qpomuthjhpjivauuvjso-auth-token=old",
          "next-router-prefetch": "1",
        },
      }),
    );
    expect(getUser).not.toHaveBeenCalled();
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
    expect(tree).not.toContain("Loading events");
  });
});
