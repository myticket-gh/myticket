import { afterEach, describe, expect, it, vi } from "vitest";

import { placeHold, simulateLocalPayment, startPayment } from "@/lib/checkout/server";
import { memoryStore } from "@/lib/checkout/memory";
import { quoteOrder } from "@/lib/fees/quote";
import { takeTurn, type WaSession } from "@/lib/whatsapp/turn";
import { outboxForReference, resetWhatsappOutbox } from "@/lib/whatsapp/outbox";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";

const phone = "233244000000";

function event() {
  return memoryStore().getEvent("example-highlife")!;
}

async function say(session: WaSession | null, text: string) {
  return takeTurn(session, { phone, text }, deps());
}

function deps() {
  return {
    async events() {
      return [event()].filter((item) => item.whatsappSales !== false && item.status === "published");
    },
    async eventByCode(code: string) {
      const found = memoryStore().getEvent(code.trim().toLowerCase());
      if (found) return found;
      const titled = memoryStore().events.find((item) => item.title.toLowerCase().includes(code.trim().toLowerCase()));
      return titled ? memoryStore().getEvent(titled.slug) : null;
    },
    quote(tierId: string, quantity: number) {
      const tier = event().tiers.find((item) => item.id === tierId);
      if (!tier) return null;
      return quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
    },
    hold(tierId: string, quantity: number) {
      return placeHold({
        eventId: event().id,
        tierId,
        quantity,
        idempotencyKey: `wa-hold-${phone}-${tierId}-${quantity}`,
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    pay(orderId: string, name: string) {
      return startPayment({
        orderId,
        idempotencyKey: `wa-pay-${orderId}`,
        channel: "momo",
        network: "mtn",
        name,
        phone: "+233244000000",
        email: "buyer@messages.myticket.test",
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    markLocal(reference: string) {
      return simulateLocalPayment(reference);
    },
  };
}

describe("whatsapp buying", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    memoryStore().holds.length = 0;
    memoryStore().orders.length = 0;
    memoryStore().payments.length = 0;
    resetWhatsappSessions();
    resetWhatsappOutbox();
  });

  it("reviews GH¢109.64, holds once, and sends one ticket link after the test payment", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const opened = await say(null, "example-highlife");
    expect(opened.replies.join(" ")).toMatch(/YES/i);
    const agreed = await say(opened.session, "YES");
    expect(agreed.replies.join(" ")).toMatch(/GH¢\s*109\.64/);
    const tier = await say(agreed.session, "tier:t-100");
    const qty = await say(tier.session, "qty:1");
    const named = await say(qty.session, "Ama Mensah");
    expect(named.replies.join(" ")).toMatch(/GH¢\s*109\.64/);
    expect(named.replies.join(" ")).toMatch(/10 minute/i);
    expect(memoryStore().holds).toHaveLength(1);
    expect(memoryStore().holds[0]?.quantity).toBe(1);
    const pay = await say(named.session, "pay");
    const waiting = await say(pay.session, "mtn");
    expect(waiting.replies.join(" ")).toMatch(/no money|test payment|approve/i);
    const paid = await say(waiting.session, "PAID");
    expect(paid.replies.join(" ")).toMatch(/\/c\//);
    const reference = waiting.session.reference ?? paid.session.reference ?? "";
    expect(outboxForReference(reference)).toHaveLength(1);
    const again = await say(paid.session, "PAID");
    expect(outboxForReference(reference)).toHaveLength(1);
    expect(again.replies.join(" ")).not.toMatch(/second charge/i);
    expect(memoryStore().orders.filter((order) => order.status === "paid")).toHaveLength(1);
  });

  it("asks again for an emoji-only name and a name longer than 60 characters", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    let session: WaSession | null = null;
    for (const text of ["example-highlife", "YES", "tier:t-100", "qty:1"]) {
      const next = await say(session, text);
      session = next.session;
    }
    const emoji = await say(session, "🎉");
    expect(emoji.replies.join(" ")).toMatch(/name/i);
    expect(emoji.session.step).toBe("name");
    const long = await say(emoji.session, "A".repeat(61));
    expect(long.session.step).toBe("name");
    expect(memoryStore().holds).toHaveLength(0);
  });

  it("claims a free ticket in the chat without a payment", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const freeDeps = {
      ...deps(),
      async events() {
        const free = memoryStore().getEvent("example-listening");
        return free ? [free] : [];
      },
      async eventByCode(code: string) {
        return memoryStore().getEvent(code.trim().toLowerCase());
      },
      quote(tierId: string, quantity: number) {
        const event = memoryStore().events.find((item) => item.tiers.some((tier) => tier.id === tierId));
        const tier = event?.tiers.find((item) => item.id === tierId);
        if (!tier) return null;
        return quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
      },
      hold(tierId: string, quantity: number) {
        const event = memoryStore().events.find((item) => item.tiers.some((tier) => tier.id === tierId));
        return placeHold({
          eventId: event?.id ?? "",
          tierId,
          quantity,
          idempotencyKey: `wa-hold-${phone}-${tierId}-${quantity}`,
          turnstileToken: null,
          remoteIp: null,
          humanCheck: "whatsapp",
        });
      },
      claim(tierId: string, quantity: number, name: string) {
        const event = memoryStore().events.find((item) => item.tiers.some((tier) => tier.id === tierId));
        return import("@/lib/checkout/server").then((mod) =>
          mod.claimFree({
            eventId: event?.id ?? "",
            tierId,
            quantity,
            name,
            phone: "+233244000000",
            phoneAgain: "+233244000000",
            idempotencyKey: `wa-free-${phone}-${tierId}-${quantity}`,
            turnstileToken: null,
            remoteIp: null,
            humanCheck: "whatsapp",
          }),
        );
      },
    };
    let session: WaSession | null = null;
    for (const text of ["example-listening", "YES", "tier:t-free", "qty:1", "Ama Mensah", "CONFIRM"]) {
      const next = await takeTurn(session, { phone, text }, freeDeps);
      session = next.session;
      if (text === "CONFIRM") expect(next.replies.join(" ")).toMatch(/\/c\/free_/);
    }
    expect(memoryStore().orders.filter((order) => order.status === "paid" && order.facePesewas === 0)).toHaveLength(1);
    expect(outboxForReference(session?.reference ?? "")).toHaveLength(1);
  });

  it("stops messages until START", async () => {
    const stopped = await say(null, "STOP");
    expect(stopped.session.stopped).toBe(true);
    const blocked = await say(stopped.session, "example-highlife");
    expect(blocked.replies.join(" ")).toMatch(/START/);
    expect(blocked.session.step).not.toBe("tier");
  });
});
