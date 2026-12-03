import { describe, expect, it } from "vitest";

import { refundTestCharge } from "@/lib/payments/paystack";

describe("paystack refund reference", () => {
  it("sends the same refund reference on the first call and the retry", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ data: { id: 9, status: "pending" } }), { status: 200 });
    }) as typeof fetch;
    const input = {
      reference: "mt_original",
      amountPesewas: 2500,
      refundReference: "rf-11111111-1111-1111-1111-111111111111",
    } as Parameters<typeof refundTestCharge>[0];
    await refundTestCharge(input, "sk_test_unit_placeholder", fetchImpl);
    await refundTestCharge(input, "sk_test_unit_placeholder", fetchImpl);
    expect(bodies[0]?.transaction).toBe("mt_original");
    expect(bodies[0]?.reference).toBe("rf-11111111-1111-1111-1111-111111111111");
    expect(bodies[1]?.reference).toBe(bodies[0]?.reference);
  });
});
