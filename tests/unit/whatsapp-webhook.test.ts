import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { POST, GET } from "@/app/api/whatsapp/webhook/route";
import { memoryStore } from "@/lib/checkout/memory";
import { resetRateLimits } from "@/lib/rate-limit/memory";
import { resetWhatsappRateNotices } from "@/lib/whatsapp/remote";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";

const secret = "whsec_test_only";

function signed(body: string) {
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return new Request("http://127.0.0.1/api/whatsapp/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${signature}` },
    body,
  });
}

function payload(id: string, text: string) {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ from: "233244000000", id, type: "text", text: { body: text }, timestamp: "1710000000" }],
            },
          },
        ],
      },
    ],
  });
}

describe("whatsapp webhook", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetRateLimits();
    resetWhatsappRateNotices();
    resetWhatsappSessions();
    memoryStore().holds.length = 0;
  });

  it("answers the verify handshake and rejects a bad signature", async () => {
    vi.stubEnv("MYTICKET_WHATSAPP_VERIFY_TOKEN", "verify-test-token");
    vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
    const url = "http://127.0.0.1/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-test-token&hub.challenge=12345";
    const handshake = await GET(new Request(url));
    expect(handshake.status).toBe(200);
    expect(await handshake.text()).toBe("12345");
    const forged = await POST(
      new Request("http://127.0.0.1/api/whatsapp/webhook", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
        body: payload("wamid.forged", "hello"),
      }),
    );
    expect(forged.status).toBe(401);
    expect(memoryStore().holds).toHaveLength(0);
  });

  it("treats the same message id as a no-op", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const body = payload("wamid.once", "YES");
    const first = await POST(signed(body));
    const second = await POST(signed(body));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const again = (await second.json()) as { replay?: boolean };
    expect(again.replay).toBe(true);
  });

  it("sends the slow-down message once when a phone goes over the limit", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "test-token");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "109876543210");
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
      sent.push(String(init?.body ?? ""));
      return new Response("{}", { status: 200 });
    });
    for (let index = 0; index < 22; index += 1) {
      const response = await POST(signed(payload(`wamid.rate.${index}.limit`, "hello")));
      expect(response.status).toBe(200);
    }
    const notices = sent.filter((body) => /too quickly/i.test(body));
    expect(notices).toHaveLength(1);
  });
});
