import { afterEach, describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
);
const rpc = vi.hoisted(() => vi.fn(async () => ({ data: { ok: true }, error: null })));
const getAal = vi.hoisted(() =>
  vi.fn(async () => ({ data: { currentLevel: "aal1", nextLevel: "aal2" }, error: null })),
);

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: getAal,
        listFactors: async () => ({ data: { totp: [{ status: "verified" }] }, error: null }),
      },
    },
  }),
}));

import { POST } from "@/app/api/admin/limit-request/route";

const previousEnvironment = process.env.ENVIRONMENT;
const previousServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  rpc.mockClear();
  getAal.mockClear();
  redirect.mockClear();
  if (previousEnvironment === undefined) delete process.env.ENVIRONMENT;
  else process.env.ENVIRONMENT = previousEnvironment;
  if (previousServiceRole === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceRole;
});

describe("admin limit decision route", () => {
  it("sends a password-only admin to the MFA step and does not decide the request", async () => {
    process.env.ENVIRONMENT = "production";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
    const form = new FormData();
    form.set("id", "11111111-1111-1111-1111-111111111111");
    form.set("approve", "true");
    const request = new Request("http://localhost/api/admin/limit-request", { method: "POST", body: form });
    await expect(POST(request)).rejects.toThrow(/\/admin\/mfa/);
    expect(rpc).not.toHaveBeenCalled();
  });
});
