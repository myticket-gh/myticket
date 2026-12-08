import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { paidWordAllowed, whatsappSenderAllowed } from "@/lib/whatsapp/guard";
import { resetWhatsappOutbox } from "@/lib/whatsapp/outbox";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";
import { takeTurn, type WaSession } from "@/lib/whatsapp/turn";
import { quoteOrder } from "@/lib/fees/quote";
import { placeHold, startPayment } from "@/lib/checkout/server";

const phone = "233244000099";

afterEach(() => {
  vi.unstubAllEnvs();
  resetWhatsappSessions();
  resetWhatsappOutbox();
  memoryStore().holds.length = 0;
  memoryStore().orders.length = 0;
  memoryStore().payments.length = 0;
});

describe("whatsapp sender allowlist", () => {
  it("rejects every sender outside local dev when the allowlist is empty", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_WHATSAPP_TEST_ALLOWLIST", "");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "");
    expect(whatsappSenderAllowed("233244000000")).toBe(false);
  });

  it("accepts a listed sender, and every sender only when the explicit switch is on", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "");
    vi.stubEnv("MYTICKET_WHATSAPP_TEST_ALLOWLIST", "233244000000");
    expect(whatsappSenderAllowed("233244000000")).toBe(true);
    expect(whatsappSenderAllowed("233200000000")).toBe(false);
    vi.stubEnv("MYTICKET_WHATSAPP_TEST_ALLOWLIST", "");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "true");
    expect(whatsappSenderAllowed("233200000000")).toBe(true);
  });

  it("accepts senders in local dev when the allowlist is empty", () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_WHATSAPP_TEST_ALLOWLIST", "");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "");
    expect(whatsappSenderAllowed("233244000000")).toBe(true);
  });
});

describe("the word PAID", () => {
  it("does not mark an order paid in production just because the Paystack secret is missing", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(paidWordAllowed()).toBe(false);
    const session: WaSession = {
      phone,
      optedIn: true,
      stopped: false,
      step: "wait",
      reference: "mt_prod_unpaid",
      orderId: "order-prod",
      name: "Ama Mensah",
    };
    const next = await takeTurn(session, { phone, text: "PAID" }, {
      events: async () => [],
      eventByCode: async () => null,
      quote: () => null,
      hold: async () => ({ ok: false }),
      pay: async () => ({ ok: false }),
      markLocal: (reference) => import("@/lib/checkout/server").then((mod) => mod.simulateLocalPayment(reference)),
    });
    expect(next.replies.join(" ")).not.toMatch(/\/c\//);
    expect(memoryStore().orders.filter((order) => order.status === "paid")).toHaveLength(0);
  });

  it("still allows the local test word when local dev has no Paystack secret", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(paidWordAllowed()).toBe(true);
    const event = memoryStore().getEvent("example-highlife");
    const held = await placeHold({
      eventId: event?.id ?? "",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "wa-hold-guard-local-paid",
      turnstileToken: null,
      remoteIp: null,
      humanCheck: "whatsapp",
    });
    if (!held.ok || typeof held.orderId !== "string") throw new Error("hold failed");
    const started = await startPayment({
      orderId: held.orderId,
      idempotencyKey: `wa-pay-${held.orderId}`,
      channel: "momo",
      network: "mtn",
      name: "Ama Mensah",
      phone: "+233244000099",
      email: "buyer@messages.myticket.test",
      turnstileToken: null,
      remoteIp: null,
      humanCheck: "whatsapp",
    });
    if (!started.ok || !("reference" in started) || typeof started.reference !== "string") throw new Error("pay failed");
    const next = await takeTurn(
      {
        phone,
        optedIn: true,
        stopped: false,
        step: "wait",
        reference: started.reference,
        orderId: held.orderId,
        name: "Ama Mensah",
      },
      { phone, text: "PAID" },
      {
        events: async () => [],
        eventByCode: async () => null,
        quote: (tierId, quantity) => {
          const tier = event?.tiers.find((item) => item.id === tierId);
          if (!tier) return null;
          return quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
        },
        hold: async () => ({ ok: false }),
        pay: async () => ({ ok: false }),
        markLocal: (reference) => import("@/lib/checkout/server").then((mod) => mod.simulateLocalPayment(reference)),
      },
    );
    expect(next.replies.join(" ")).toMatch(/\/c\//);
  });
});
