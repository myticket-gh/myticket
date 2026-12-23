import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser,
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: "aal1" }, error: null })),
        listFactors: vi.fn(async () => ({ data: { totp: [] }, error: null })),
      },
    },
    rpc: vi.fn(async () => ({ data: false, error: null })),
  }),
}));

import { middleware } from "@/middleware";

function request(url: string, cookie?: string): NextRequest {
  return new NextRequest(url, cookie ? { headers: { cookie } } : undefined);
}

afterEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: null }, error: null });
  vi.unstubAllEnvs();
});

describe("preview and design-system gates", () => {
  it("returns 404 for preview and design-system on the staging workers.dev host", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    const preview = await middleware(request("https://myticket-staging.theouterspacegh.workers.dev/preview/g1"));
    const design = await middleware(request("https://myticket-staging.theouterspacegh.workers.dev/design-system"));
    expect(preview.status).toBe(404);
    expect(design.status).toBe(404);
  });

  it("keeps preview and design-system reachable on localhost for Playwright", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    const preview = await middleware(request("http://127.0.0.1:3100/preview/g1"));
    const design = await middleware(request("http://localhost:3100/design-system"));
    expect(preview.status).not.toBe(404);
    expect(design.status).not.toBe(404);
  });
});

describe("middleware session refresh guards", () => {
  it("does not call Auth when the request has no Supabase session cookie", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    await middleware(request("https://myticket-staging.theouterspacegh.workers.dev/contact"));
    expect(getUser).not.toHaveBeenCalled();
  });

  it("times out a hung Auth refresh instead of blocking the request", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    getUser.mockImplementation(() => new Promise(() => undefined));
    const started = Date.now();
    const response = await middleware(
      request("https://myticket-staging.theouterspacegh.workers.dev/contact", "sb-qpomuthjhpjivauuvjso-auth-token=abc"),
    );
    expect(Date.now() - started).toBeLessThan(4000);
    expect(response.status).toBe(200);
  });
});
