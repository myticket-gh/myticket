import { readFileSync } from "node:fs";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { getUser, getAal, listFactors, rpc, verifyJwt } = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null as { email?: string } | null }, error: null })),
  getAal: vi.fn(async () => ({ data: { currentLevel: "aal1" }, error: null })),
  listFactors: vi.fn(async () => ({ data: { totp: [] as { status?: string }[] }, error: null })),
  rpc: vi.fn(async () => ({ data: false, error: null })),
  verifyJwt: vi.fn(async () => false),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser,
      mfa: {
        getAuthenticatorAssuranceLevel: getAal,
        listFactors,
      },
    },
    rpc,
  }),
}));

vi.mock("@/lib/cloudflare-access/verify-access-jwt", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cloudflare-access/verify-access-jwt")>(
    "@/lib/cloudflare-access/verify-access-jwt",
  );
  return {
    ...actual,
    verifyCloudflareAccessJwt: verifyJwt,
  };
});

import { middleware } from "@/middleware";

function request(path: string, headers?: HeadersInit): NextRequest {
  return new NextRequest(`http://127.0.0.1${path}`, { headers });
}

async function jsonBody(response: Response): Promise<unknown> {
  return response.json();
}

afterEach(() => {
  getUser.mockReset();
  getAal.mockReset();
  listFactors.mockReset();
  rpc.mockReset();
  verifyJwt.mockReset();
  getUser.mockResolvedValue({ data: { user: null }, error: null });
  getAal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null });
  listFactors.mockResolvedValue({ data: { totp: [] }, error: null });
  rpc.mockResolvedValue({ data: false, error: null });
  verifyJwt.mockResolvedValue(false);
  vi.unstubAllEnvs();
});

describe("production preview and demo gates", () => {
  it("returns 404 for /preview/* in production", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    const response = await middleware(request("/preview/g1/s04"));
    expect(response.status).toBe(404);
  });

  it("returns 404 for /api/demo/rate-limit in production", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    const response = await middleware(request("/api/demo/rate-limit"));
    expect(response.status).toBe(404);
  });

  it("leaves /preview/* and /api/demo/* reachable on localhost even when APP_ENV is staging", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    const preview = await middleware(request("/preview/g1/s04"));
    const demo = await middleware(request("/api/demo/rate-limit"));
    expect(preview.status).not.toBe(404);
    expect(demo.status).not.toBe(404);
  });
});

describe("/api/admin Cloudflare Access, allowlist, and AAL2", () => {
  it("returns JSON 404 when Cloudflare Access is configured and the JWT is missing", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", "myticket.cloudflareaccess.com");
    vi.stubEnv("CF_ACCESS_AUD", "admin-audience");
    const response = await middleware(request("/api/admin/payout-release"));
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type") ?? "").toMatch(/application\/json/);
    expect(response.headers.get("location")).toBeNull();
    await expect(jsonBody(response)).resolves.toEqual({ error: "not_found" });
  });

  it("returns JSON 401 when the caller is not signed in", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("ADMIN_ALLOWLIST_EMAILS", "owner@example.com");
    const response = await middleware(request("/api/admin/limit-request"));
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type") ?? "").toMatch(/application\/json/);
    expect(response.headers.get("location")).toBeNull();
    await expect(jsonBody(response)).resolves.toEqual({ error: "unauthorized" });
  });

  it("returns JSON 403 when the signed-in user is not on the admin allowlist", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("ADMIN_ALLOWLIST_EMAILS", "owner@example.com");
    getUser.mockResolvedValue({ data: { user: { email: "buyer@example.com" } }, error: null });
    const response = await middleware(request("/api/admin/reports"));
    expect(response.status).toBe(403);
    expect(response.headers.get("content-type") ?? "").toMatch(/application\/json/);
    expect(response.headers.get("location")).toBeNull();
    await expect(jsonBody(response)).resolves.toEqual({ error: "forbidden" });
  });

  it("returns JSON 403 when an allowlisted admin is still at AAL1", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("ADMIN_ALLOWLIST_EMAILS", "owner@example.com");
    getUser.mockResolvedValue({ data: { user: { email: "owner@example.com" } }, error: null });
    getAal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null });
    const response = await middleware(request("/api/admin/sales-holds"));
    expect(response.status).toBe(403);
    expect(response.headers.get("content-type") ?? "").toMatch(/application\/json/);
    expect(response.headers.get("location")).toBeNull();
    await expect(jsonBody(response)).resolves.toEqual({ error: "mfa_required" });
  });
});

describe("/admin/limits local preview bypass", () => {
  it("uses appEnvironment() for the local preview bypass instead of raw ENVIRONMENT", () => {
    const source = readFileSync("src/middleware.ts", "utf8");
    expect(source).toContain("appEnvironment()");
    expect(source).not.toContain('process.env.ENVIRONMENT === "local"');
  });

  it("lets /admin/limits through when APP_ENV is local even if ENVIRONMENT is unset", async () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("ENVIRONMENT", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    const response = await middleware(request("/admin/limits"));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("lets the local preview admin queue post to /api/admin/limit-request", async () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    const response = await middleware(request("/api/admin/limit-request"));
    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
    expect(response.headers.get("location")).toBeNull();
  });
});
