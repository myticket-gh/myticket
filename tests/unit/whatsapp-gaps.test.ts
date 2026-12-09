import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { placeHold, startPayment, checkoutLinkForOrder } from "@/lib/checkout/server";
import { quoteOrder } from "@/lib/fees/quote";
import { holdEndingCopy } from "@/lib/whatsapp/hold";
import { graphPayload } from "@/lib/whatsapp/outbound";
import { enqueueTicketLink, outboxForReference, resetWhatsappOutbox } from "@/lib/whatsapp/outbox";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";
import { takeTurn, type WaSession } from "@/lib/whatsapp/turn";

const phone = "233244000111";

function deps(payPhone?: { value: string }) {
  const event = () => memoryStore().getEvent("example-highlife");
  return {
    async events() {
      const found = event();
      return found ? [found] : [];
    },
    async eventByCode(code: string) {
      return memoryStore().getEvent(code.trim().toLowerCase());
    },
    quote(tierId: string, quantity: number) {
      const tier = event()?.tiers.find((item) => item.id === tierId);
      if (!tier) return null;
      return quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
    },
    hold(tierId: string, quantity: number) {
      return placeHold({
        eventId: event()?.id ?? "",
        tierId,
        quantity,
        idempotencyKey: `wa-hold-${phone}-${tierId}-${quantity}`,
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    pay(orderId: string, name: string, network?: string, momoPhone?: string) {
      if (payPhone && momoPhone) payPhone.value = momoPhone;
      return startPayment({
        orderId,
        idempotencyKey: `wa-pay-${orderId}`,
        channel: "momo",
        network: network === "telecel" ? "telecel" : network === "at" ? "at" : "mtn",
        name,
        phone: momoPhone || "+233244000111",
        email: "buyer@messages.myticket.test",
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    async coupon(orderId: string, code: string) {
      const { redeemCoupon } = await import("@/lib/checkout/server");
      return redeemCoupon(orderId, code);
    },
    payLink(orderId: string) {
      return checkoutLinkForOrder(orderId, "buyer@messages.myticket.test");
    },
    markLocal(reference: string) {
      return import("@/lib/checkout/server").then((mod) => mod.simulateLocalPayment(reference));
    },
  };
}

async function reachReview() {
  let session: WaSession | null = null;
  const steps = ["example-highlife", "YES", "tier:t-100", "qty:1", "Ama Mensah"];
  let last = await takeTurn(null, { phone, text: steps[0] }, deps());
  session = last.session;
  for (const text of steps.slice(1)) {
    last = await takeTurn(session, { phone, text }, deps());
    session = last.session;
  }
  return last;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetWhatsappSessions();
  resetWhatsappOutbox();
  memoryStore().holds.length = 0;
  memoryStore().orders.length = 0;
  memoryStore().payments.length = 0;
  memoryStore().coupons.length = 0;
});

describe("whatsapp gaps", () => {
  it("applies a coupon with the existing checkout function and rejects a bad code", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    memoryStore().upsertCoupon({ eventId: "e-highlife", code: "SAVE10", kind: "percent", percentOff: 10, uses: 0, active: true });
    const reviewed = await reachReview();
    const bad = await takeTurn(reviewed.session, { phone, text: "NOPE" }, deps());
    expect(bad.replies.join(" ")).toMatch(/not accepted/i);
    expect(memoryStore().orders.filter((order) => order.coupon)).toHaveLength(0);
    const saved = await takeTurn(bad.session, { phone, text: "SAVE10" }, deps());
    expect(memoryStore().orders.some((order) => order.coupon === "SAVE10")).toBe(true);
    expect(saved.replies.join(" ")).not.toMatch(/109\.64/);
    const pay = saved.messages.find((message) => message.buttons?.some((button) => button.id === "pay"));
    expect(pay?.buttons?.length).toBeLessThanOrEqual(3);
    expect(pay?.buttons?.every((button) => button.title.length <= 20)).toBe(true);
  });

  it("sends the prompt to a second MoMo number", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const reviewed = await reachReview();
    const payPhone = { value: "" };
    const local = deps(payPhone);
    const paying = await takeTurn(reviewed.session, { phone, text: "PAY" }, local);
    const numbered = await takeTurn(paying.session, { phone, text: "0244000001" }, local);
    expect(numbered.replies.join(" ")).toMatch(/MTN/);
    await takeTurn(numbered.session, { phone, text: "MTN" }, local);
    expect(payPhone.value).toBe("+233244000001");
    const network = paying.messages.find((message) => message.buttons);
    expect(network?.buttons?.map((button) => button.title)).toEqual(["MTN", "Telecel", "AT Money"]);
  });

  it("returns one Paystack test link and does not initialize a second time", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const reviewed = await reachReview();
    const started = await takeTurn(reviewed.session, { phone, text: "PAY" }, deps());
    await takeTurn(started.session, { phone, text: "MTN" }, deps());
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_example");
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return new Response(JSON.stringify({ data: { authorization_url: "https://checkout.paystack.com/wa-once" } }), { status: 200 });
    });
    const first = await takeTurn(memoryStore() && (await import("@/lib/whatsapp/session")).readSessions().find((item) => item.phone === phone)!, { phone, text: "LINK" }, deps());
    const second = await takeTurn(first.session, { phone, text: "LINK" }, deps());
    expect(calls).toBe(1);
    expect(first.replies.join(" ")).toContain("https://checkout.paystack.com/wa-once");
    expect(second.replies.join(" ")).toContain("https://checkout.paystack.com/wa-once");
    const cta = second.messages.find((message) => message.cta);
    expect(cta?.buttons).toBeUndefined();
    expect(cta?.cta?.url).toBe("https://checkout.paystack.com/wa-once");
    expect(memoryStore().payments).toHaveLength(1);
  });

  it("asks for a date only when the event has two or more", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    const base = deps();
    const dated = {
      ...base,
      async eventByCode(code: string) {
        const event = await base.eventByCode(code);
        if (!event) return null;
        return { ...event, dates: [{ id: "fri", label: "Fri 18 Dec" }, { id: "sat", label: "Sat 19 Dec" }] };
      },
    };
    const opened = await takeTurn(null, { phone, text: "example-highlife" }, dated);
    const yes = await takeTurn(opened.session, { phone, text: "YES" }, dated);
    expect(yes.replies.join(" ")).toMatch(/Fri 18 Dec/);
    expect(yes.messages.some((message) => message.list?.rows.some((row) => row.id === "date:sat"))).toBe(true);
    const picked = await takeTurn(yes.session, { phone, text: "date:sat" }, dated);
    expect(picked.replies.join(" ")).toMatch(/109\.64/);
    expect(picked.session.dateId).toBe("sat");
  });

  it("resends the same ticket link without a second order", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const reviewed = await reachReview();
    const paying = await takeTurn(reviewed.session, { phone, text: "PAY" }, deps());
    const waiting = await takeTurn(paying.session, { phone, text: "MTN" }, deps());
    const paid = await takeTurn(waiting.session, { phone, text: "PAID" }, deps());
    const reference = paid.session.reference ?? "";
    const again = await takeTurn(paid.session, { phone, text: "TICKETS" }, deps());
    expect(again.replies.join(" ")).toContain(`/c/${reference}`);
    expect(outboxForReference(reference).length).toBeGreaterThanOrEqual(2);
    expect(memoryStore().orders.filter((order) => order.status === "paid")).toHaveLength(1);
  });

  it("simulates decline, timeout, and insufficient funds without taking money", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const reviewed = await reachReview();
    const paying = await takeTurn(reviewed.session, { phone, text: "PAY" }, deps());
    const waiting = await takeTurn(paying.session, { phone, text: "MTN" }, deps());
    for (const word of ["DECLINED", "TIMEOUT", "INSUFFICIENT"]) {
      const next = await takeTurn(waiting.session, { phone, text: word }, deps());
      expect(next.replies.join(" ")).toMatch(/no money/i);
      expect(next.session.step).not.toBe("done");
    }
    expect(memoryStore().orders.filter((order) => order.status === "paid")).toHaveLength(0);
  });

  it("does not say tickets are held when the hold has already expired", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const session: WaSession = {
      phone,
      optedIn: true,
      stopped: false,
      step: "name",
      tierId: "t-100",
      quantity: 1,
      pendingCode: "example-highlife",
      eventTitle: "Highlife Night",
    };
    const past = new Date(Date.now() - 60_000).toISOString();
    const result = await takeTurn(session, { phone, text: "Ama Mensah" }, {
      ...deps(),
      hold: async () => ({ ok: true, orderId: "order-expired", buyerTotalPesewas: 10964, expiresAt: past }),
    });
    expect(result.replies.join(" ")).not.toMatch(/held for 10 minutes/i);
    expect(result.replies.join(" ")).toMatch(/no longer held/i);
  });

  it("does not mention typing PAID when the test word is off", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_example");
    const session: WaSession = {
      phone,
      optedIn: true,
      stopped: false,
      step: "network",
      orderId: "order-paid-off",
      name: "Ama Mensah",
    };
    const waiting = await takeTurn(session, { phone, text: "MTN" }, {
      ...deps(),
      pay: async () => ({ ok: true, reference: "ref-paid-off" }),
    });
    expect(waiting.replies.join(" ")).not.toMatch(/reply paid/i);
    expect(waiting.replies.join(" ")).toMatch(/link/i);
    const still = await takeTurn(waiting.session, { phone, text: "hello" }, deps());
    expect(still.replies.join(" ")).not.toMatch(/reply paid/i);
  });

  it("warns once when the hold has two minutes left", () => {
    const soon = new Date(Date.now() + 60_000).toISOString();
    expect(holdEndingCopy(soon, Date.now(), false)).toMatch(/2 minutes/i);
    expect(holdEndingCopy(soon, Date.now(), true)).toBeNull();
    expect(holdEndingCopy(new Date(Date.now() + 5 * 60_000).toISOString(), Date.now(), false)).toBeNull();
  });

  it("sends a poster image only for a public https poster, and builds reply buttons", () => {
    enqueueTicketLink({
      reference: "mt_poster",
      to: phone,
      title: "Highlife Night",
      path: "/c/mt_poster",
      imageUrl: "https://cdn.example.com/poster.jpg",
    });
    const row = outboxForReference("mt_poster")[0];
    expect(row?.imageUrl).toBe("https://cdn.example.com/poster.jpg");
    const payload = graphPayload(phone, {
      text: "Pick a ticket",
      template: "wa_review",
      buttons: [{ id: "pay", title: "Pay" }, { id: "coupon", title: "Coupon" }],
    });
    expect(payload.type).toBe("interactive");
    const interactive = payload.interactive as { type: string; action: { buttons: { reply: { title: string } }[] } };
    expect(interactive.type).toBe("button");
    expect(interactive.action.buttons).toHaveLength(2);
    expect(interactive.action.buttons.every((button) => button.reply.title.length <= 20)).toBe(true);
  });
});
