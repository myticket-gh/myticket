import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { startPackPurchase, verifyAndMark } from "@/lib/checkout/server";
import { quoteOrder } from "@/lib/fees/quote";

function packTickets(eventId: string): number {
  return memoryStore()
    .packs.filter((pack) => pack.eventId === eventId)
    .reduce((sum, pack) => sum + pack.bought - pack.used, 0);
}

describe("pack purchase", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("charges the pack with the same fee function, then records it once after Paystack verifies", async () => {
    const fifty = quoteOrder([{ unitPricePesewas: 2500, quantity: 1, admitsCount: 1 }]);
    expect(fifty).toMatchObject({
      ticketPesewas: 2500,
      bookingFeePesewas: 300,
      paymentFeePesewas: 56,
      buyerTotalPesewas: 2856,
    });
    const hundred = quoteOrder([{ unitPricePesewas: 10000, quantity: 1, admitsCount: 1 }]);
    expect(hundred.buyerTotalPesewas).toBe(10964);

    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const labelled = await startPackPurchase({
      eventId: "e-highlife",
      size: 50,
      idempotencyKey: "pack-local-key-0001",
      clientAmountPesewas: 1,
    });
    expect(labelled.ok).toBe(true);
    if (!labelled.ok) return;
    expect(labelled.amountPesewas).toBe(2856);
    expect(labelled.mode).toBe("local-stub");
    if (labelled.mode !== "local-stub") return;
    expect(labelled.label).toMatch(/test/i);
    expect(packTickets("e-highlife")).toBe(0);

    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const bodies: { url: string; amount?: number }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const payload = init?.body ? (JSON.parse(String(init.body)) as { amount?: number }) : {};
      bodies.push({ url: String(url), amount: payload.amount });
      if (String(url).includes("/transaction/initialize")) {
        return new Response(JSON.stringify({ data: { authorization_url: "https://checkout.paystack.com/pack-unit", reference: "ignored" } }), {
          status: 200,
        });
      }
      if (String(url).includes("/refund")) return new Response("{}", { status: 200 });
      const reference = String(url).split("/").pop();
      return new Response(
        JSON.stringify({ data: { status: "success", amount: 1, currency: "GHS", reference } }),
        { status: 200 },
      );
    });

    const started = await startPackPurchase({
      eventId: "e-highlife",
      size: 50,
      idempotencyKey: "pack-pay-key-000001",
      clientAmountPesewas: 1,
      email: "organiser@example.test",
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.amountPesewas).toBe(2856);
    expect(started.mode).toBe("paystack");
    expect(bodies.some((call) => call.url.includes("/transaction/initialize") && call.amount === 2856)).toBe(true);
    expect(bodies.some((call) => call.amount === 1)).toBe(false);
    expect(packTickets("e-highlife")).toBe(0);

    const again = await startPackPurchase({
      eventId: "e-highlife",
      size: 50,
      idempotencyKey: "pack-pay-key-000001",
      email: "organiser@example.test",
    });
    expect(again.ok && again.replay).toBe(true);
    if (!again.ok || !("authorizationUrl" in again)) throw new Error("replay omitted the Paystack link");
    expect(again.authorizationUrl).toBe("https://checkout.paystack.com/pack-unit");
    expect(bodies.filter((call) => call.url.includes("/transaction/initialize"))).toHaveLength(1);

    const mismatch = await verifyAndMark(started.reference);
    expect(mismatch && "marked" in mismatch && mismatch.marked.result).toBe("amount_mismatch");
    expect(packTickets("e-highlife")).toBe(0);
    expect(bodies.some((call) => call.url.includes("/refund"))).toBe(false);
    expect(memoryStore().refundRetries.find((job) => job.reference === started.reference)?.status).toBe("needs_attention");

    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("/refund")) return new Response("{}", { status: 200 });
      const reference = String(url).split("/").pop();
      return new Response(
        JSON.stringify({ data: { status: "success", amount: 2856, currency: "GHS", reference } }),
        { status: 200 },
      );
    });
    const paid = await verifyAndMark(started.reference);
    expect(paid && "marked" in paid && paid.marked.result).toBe("pack_recorded");
    expect(packTickets("e-highlife")).toBe(50);
    const repeat = await verifyAndMark(started.reference);
    expect(repeat && "marked" in repeat && repeat.marked.result).toBe("duplicate_noop");
    expect(packTickets("e-highlife")).toBe(50);
  });
});
