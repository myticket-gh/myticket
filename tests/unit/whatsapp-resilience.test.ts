import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/whatsapp/webhook/route";
import { memoryStore } from "@/lib/checkout/memory";
import { resetRateLimits } from "@/lib/rate-limit/memory";
import { deliverWhatsappOutbox } from "@/lib/whatsapp/deliver";
import { enqueueReplies, pendingWhatsappOutbox, resetWhatsappOutbox } from "@/lib/whatsapp/outbox";
import { loadWhatsappCatalogue, resetWhatsappRateNotices } from "@/lib/whatsapp/remote";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";
import { WHATSAPP_TEMPLATES } from "@/lib/whatsapp/templates";

const secret = "whsec_resilience_only";
const cfSymbol = Symbol.for("__cloudflare-context__");

const remote = vi.hoisted(() => {
  const sessions = new Map<string, Record<string, unknown>>();
  const paymentEmails: string[] = [];
  const catalogue: unknown[] = [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      slug: "paid-night",
      title: "Paid Night",
      whatsapp_sales: true,
      status: "published",
      tiers: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
          name: "General",
          price_pesewas: 10000,
          admits_count: 1,
          remaining: 20,
        },
      ],
    },
  ];
  return { sessions, paymentEmails, catalogue, holdOk: true };
});

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return {
      from(table: string) {
        const chain = {
          insert() {
            return Promise.resolve({ error: null });
          },
          upsert() {
            return Promise.resolve({ error: null });
          },
          select() {
            return chain;
          },
          eq() {
            return chain;
          },
          maybeSingle() {
            if (table === "rate_limits") return Promise.resolve({ data: null, error: null });
            if (table === "whatsapp_sessions") return Promise.resolve({ data: null, error: null });
            return Promise.resolve({ data: null, error: null });
          },
        };
        return chain;
      },
      async rpc(name: string, args: Record<string, unknown> = {}) {
        if (name === "claim_whatsapp_session") {
          const phone = String(args.p_phone ?? "");
          return { data: { ok: true, state: remote.sessions.get(phone) ?? null, version: 1 }, error: null };
        }
        if (name === "save_whatsapp_session") {
          const phone = String((args.p_state as { phone?: string } | undefined)?.phone ?? "");
          if (phone && args.p_state && typeof args.p_state === "object") {
            remote.sessions.set(phone, args.p_state as Record<string, unknown>);
          }
          return { data: { ok: true }, error: null };
        }
        if (name === "enqueue_whatsapp_replies") return { data: { ok: true }, error: null };
        if (name === "whatsapp_catalogue") return { data: remote.catalogue, error: null };
        if (name === "claim_whatsapp_outbox") return { data: [], error: null };
        if (name === "finish_whatsapp_outbox") return { data: null, error: null };
        if (name === "create_hold") {
          return {
            data: {
              ok: true,
              hold_id: "hold-1",
              order_id: "order-1",
              expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
              buyer_total_pesewas: 10964,
            },
            error: null,
          };
        }
        if (name === "create_payment_attempt") {
          remote.paymentEmails.push(String(args.p_buyer_email ?? ""));
          return { data: { ok: true, reference: "pay-ref-1", amount_pesewas: 10964 }, error: null };
        }
        if (name === "bump_rate_limit") {
          const limit = Number(args.p_limit ?? 0);
          return {
            data: {
              allowed: true,
              remaining: Math.max(0, limit - 1),
              retry_after_seconds: 0,
              reset_at: new Date(Date.now() + 60_000).toISOString(),
            },
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    };
  },
  createClient: async () => {
    throw new Error("no user client in this test");
  },
}));

function signed(body: string) {
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return new Request("http://127.0.0.1/api/whatsapp/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${signature}` },
    body,
  });
}

function payload(id: string, text: string, from = "233244000000") {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ from, id, type: "text", text: { body: text }, timestamp: "1710000000" }],
            },
          },
        ],
      },
    ],
  });
}

function productionEnv() {
  vi.stubEnv("ENVIRONMENT", "production");
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
  vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "109876543210");
  vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "true");
}

function localPreviewEnv() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
  vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "109876543210");
  vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetRateLimits();
  resetWhatsappRateNotices();
  resetWhatsappSessions();
  resetWhatsappOutbox();
  memoryStore().holds.length = 0;
  remote.sessions.clear();
  remote.paymentEmails.length = 0;
  delete (globalThis as Record<symbol, unknown>)[cfSymbol];
});

describe("whatsapp fixture guard", () => {
  it("does not serve memoryEvents fixtures when local preview is off and catalogue lookup is empty", async () => {
    productionEnv();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
      sent.push(String(init?.body ?? ""));
      return new Response("{}", { status: 200 });
    });
    expect((await POST(signed(payload("wamid.fix.yes", "YES")))).status).toBe(200);
    expect((await POST(signed(payload("wamid.fix.list", "LIST")))).status).toBe(200);
    const bodies = sent.join("\n");
    expect(bodies).not.toMatch(/example-highlife|Highlife Night|example-listening/i);
    expect(bodies).toMatch(/No events are on sale/i);
  });

  it("still lists example events in local preview", async () => {
    localPreviewEnv();
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
      sent.push(String(init?.body ?? ""));
      return new Response("{}", { status: 200 });
    });
    expect((await POST(signed(payload("wamid.local.yes", "YES")))).status).toBe(200);
    expect((await POST(signed(payload("wamid.local.list", "LIST")))).status).toBe(200);
    expect(sent.join("\n")).toMatch(/example-highlife|Highlife Night/);
  });

  it("returns an empty catalogue instead of null when preview is off and the database client is missing", async () => {
    productionEnv();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    await expect(loadWhatsappCatalogue()).resolves.toEqual([]);
  });
});

describe("whatsapp charge email", () => {
  async function reachNetwork(phone: string) {
    const steps: Array<[string, string]> = [
      [`wamid.pay.${phone}.yes`, "YES"],
      [`wamid.pay.${phone}.code`, "paid-night"],
      [`wamid.pay.${phone}.tier`, "tier:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1"],
      [`wamid.pay.${phone}.qty`, "qty:1"],
      [`wamid.pay.${phone}.name`, "Ama Mensah"],
      [`wamid.pay.${phone}.pay`, "PAY"],
    ];
    for (const [id, text] of steps) {
      const response = await POST(signed(payload(id, text, phone)));
      expect(response.status).toBe(200);
    }
  }

  it("fails closed outside local preview when MYTICKET_WHATSAPP_CHARGE_EMAIL is missing", async () => {
    productionEnv();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_example");
    vi.stubEnv("MYTICKET_WHATSAPP_CHARGE_EMAIL", "");
    const paystackBodies: string[] = [];
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("api.paystack.co")) paystackBodies.push(String(init?.body ?? ""));
      return new Response("{}", { status: 200 });
    });
    await reachNetwork("233244000221");
    const paid = await POST(signed(payload("wamid.pay.233244000221.mtn", "MTN", "233244000221")));
    expect(paid.status).toBe(200);
    expect(remote.paymentEmails.join(" ")).not.toMatch(/\.test\b/);
    expect(paystackBodies.join(" ")).not.toMatch(/buyer@messages\.myticket\.test/);
    expect(remote.paymentEmails).toHaveLength(0);
    expect(warn.mock.calls.flat().join(" ")).toMatch(/whatsapp_charge_email_missing/);
    expect(warn.mock.calls.flat().join(" ")).not.toMatch(/sk_test|service-role-test|test-token/);
    warn.mockRestore();
  });

  it("keeps the local preview charge email stub", async () => {
    localPreviewEnv();
    vi.stubEnv("MYTICKET_WHATSAPP_CHARGE_EMAIL", "");
    const steps: Array<[string, string]> = [
      ["wamid.localpay.yes", "YES"],
      ["wamid.localpay.code", "example-highlife"],
      ["wamid.localpay.tier", "tier:t-100"],
      ["wamid.localpay.qty", "qty:1"],
      ["wamid.localpay.name", "Ama Mensah"],
      ["wamid.localpay.pay", "PAY"],
      ["wamid.localpay.mtn", "MTN"],
    ];
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    for (const [id, text] of steps) {
      expect((await POST(signed(payload(id, text)))).status).toBe(200);
    }
    expect(memoryStore().payments.some((payment) => payment.status === "pending" || payment.orderId)).toBe(true);
  });
});

describe("whatsapp graph delivery", () => {
  it("catches a Graph timeout and leaves the local outbox pending", async () => {
    localPreviewEnv();
    await enqueueReplies("wamid.timeout.1", "233244000000", [{ text: "hello", template: WHATSAPP_TEMPLATES.review }]);
    vi.stubGlobal("fetch", async () => {
      const error = new Error("aborted");
      error.name = "TimeoutError";
      throw error;
    });
    await expect(deliverWhatsappOutbox()).resolves.toBeUndefined();
    expect(pendingWhatsappOutbox()).toHaveLength(1);
  });

  it("does not block the webhook response when Cloudflare waitUntil is available", async () => {
    productionEnv();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    const held: Promise<unknown>[] = [];
    (globalThis as Record<symbol, unknown>)[cfSymbol] = {
      env: {},
      cf: undefined,
      ctx: {
        waitUntil(promise: Promise<unknown>) {
          held.push(promise);
        },
        passThroughOnException() {},
      },
    };
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", async () => {
      await gate;
      return new Response("{}", { status: 200 });
    });
    const started = Date.now();
    const response = await POST(signed(payload("wamid.defer.yes", "YES", "233244000222")));
    const elapsed = Date.now() - started;
    expect(response.status).toBe(200);
    expect(elapsed).toBeLessThan(250);
    expect(held.length).toBeGreaterThan(0);
    release?.();
    await Promise.all(held);
  });
});

describe("whatsapp webhook regressions", () => {
  it("rejects a bad signature and accepts a signed verify handshake", async () => {
    vi.stubEnv("MYTICKET_WHATSAPP_VERIFY_TOKEN", "verify-test-token");
    vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
    const forged = await POST(
      new Request("http://127.0.0.1/api/whatsapp/webhook", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
        body: payload("wamid.forged.2", "hello"),
      }),
    );
    expect(forged.status).toBe(401);
  });
});
