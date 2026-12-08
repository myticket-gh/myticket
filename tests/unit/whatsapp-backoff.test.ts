import { afterEach, describe, expect, it, vi } from "vitest";

import { deliverWhatsappOutbox } from "@/lib/whatsapp/deliver";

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
  vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "phone-id");
}

describe("WhatsApp outbox errors", () => {
  it("records a 403 status and Graph error type without the recipient or body", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_whatsapp_outbox") {
        return {
          data: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              template_id: "wa_review",
              payload: {
                to: "233200000099",
                body: "Which ticket?",
                message: { text: "Which ticket?", template: "wa_review" },
              },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    vi.stubGlobal("fetch", async () =>
      new Response(JSON.stringify({ error: { type: "OAuthException", message: "recipient 233200000099 body Which ticket?" } }), {
        status: 403,
      }),
    );
    await deliverWhatsappOutbox();
    const finished = rpc.mock.calls.filter((call) => call[0] === "finish_whatsapp_outbox").map((call) => call[1]);
    expect(finished).toEqual([
      expect.objectContaining({ p_ok: false, p_error: expect.stringContaining("403") }),
    ]);
    expect(String(finished[0]?.p_error)).toContain("OAuthException");
    expect(String(finished[0]?.p_error)).not.toContain("233200000099");
    expect(String(finished[0]?.p_error)).not.toContain("Which ticket?");
  });

  it("records send_exception when fetch throws, without the thrown text", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_whatsapp_outbox") {
        return {
          data: [
            {
              id: "33333333-3333-4333-8333-333333333334",
              template_id: "wa_review",
              payload: { to: "233200000099", body: "Which ticket?", message: { text: "Which ticket?", template: "wa_review" } },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("network down for 233200000099");
    });
    await deliverWhatsappOutbox();
    const finished = rpc.mock.calls.filter((call) => call[0] === "finish_whatsapp_outbox").map((call) => call[1]);
    expect(String(finished[0]?.p_error)).toContain("send_exception");
    expect(String(finished[0]?.p_error)).toContain("TypeError");
    expect(String(finished[0]?.p_error)).not.toContain("233200000099");
  });

  it("sends a malformed row straight to dead", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_whatsapp_outbox") {
        return {
          data: [{ id: "33333333-3333-4333-8333-333333333335", template_id: "wa_review", payload: { subject: "only" } }],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    await deliverWhatsappOutbox();
    expect(fetchImpl).not.toHaveBeenCalled();
    const finished = rpc.mock.calls.filter((call) => call[0] === "finish_whatsapp_outbox").map((call) => call[1]);
    expect(finished).toEqual([expect.objectContaining({ p_ok: false, p_error: "malformed_payload" })]);
  });
});
