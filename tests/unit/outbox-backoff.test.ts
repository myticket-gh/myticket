import { afterEach, describe, expect, it, vi } from "vitest";

import { deliverTicketEmail } from "@/lib/tickets/mail";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ rpc }),
  createClient: async () => {
    throw new Error("no user client in this test");
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

function production() {
  vi.stubEnv("ENVIRONMENT", "production");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("RESEND_API_KEY", "re_test_placeholder");
  vi.stubEnv("RESEND_FROM", "tickets@example.test");
}

function finishes() {
  return rpc.mock.calls.filter((call) => call[0] === "finish_email_outbox").map((call) => call[1] as { p_ok?: boolean; p_error?: string });
}

describe("email delivery errors", () => {
  it("records a 403 status and Resend error name without the recipient or body", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_email_outbox") {
        return {
          data: [
            {
              id: "11111111-1111-1111-1111-111111111111",
              payload: { to: "buyer@example.test", subject: "Your ticket", text: "Open the secret ticket page" },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    vi.stubGlobal(
      "fetch",
      (async () =>
        new Response(
          JSON.stringify({
            name: "validation_error",
            message: "You can only send testing emails to buyer@example.test",
          }),
          { status: 403 },
        )) as typeof fetch,
    );
    await deliverTicketEmail();
    const error = String(finishes()[0]?.p_error ?? "");
    expect(finishes()[0]?.p_ok).toBe(false);
    expect(error).toContain("403");
    expect(error).toContain("validation_error");
    expect(error).not.toContain("buyer@example.test");
    expect(error).not.toContain("secret ticket page");
    expect(error).not.toContain("Your ticket");
  });

  it("records send_exception when fetch throws, without the thrown text", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_email_outbox") {
        return {
          data: [
            {
              id: "22222222-2222-2222-2222-222222222222",
              payload: { to: "buyer@example.test", subject: "Your ticket", text: "hello" },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    vi.stubGlobal(
      "fetch",
      (async () => {
        throw new TypeError("network down for buyer@example.test");
      }) as typeof fetch,
    );
    await deliverTicketEmail();
    const error = String(finishes()[0]?.p_error ?? "");
    expect(error).toContain("send_exception");
    expect(error).toContain("TypeError");
    expect(error).not.toContain("buyer@example.test");
  });

  it("sends a malformed row straight to dead", async () => {
    production();
    const calls: string[] = [];
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_email_outbox") {
        return { data: [{ id: "33333333-3333-3333-3333-333333333333", payload: { subject: "only" } }], error: null };
      }
      return { data: null, error: null };
    });
    vi.stubGlobal(
      "fetch",
      (async (url: string) => {
        calls.push(String(url));
        return new Response("{}", { status: 200 });
      }) as typeof fetch,
    );
    await deliverTicketEmail();
    expect(calls).toEqual([]);
    expect(finishes()[0]).toMatchObject({ p_ok: false, p_error: "malformed_payload" });
  });
});
