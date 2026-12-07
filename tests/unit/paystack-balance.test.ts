import { afterEach, describe, expect, it, vi } from "vitest";

import { PaystackModeError } from "@/lib/payments/paystack";
import * as paystack from "@/lib/payments/paystack";

type BalanceResult = { ok: true; balancePesewas: number } | { ok: false };
type BalanceFn = (secret: string, fetchImpl?: typeof fetch) => Promise<BalanceResult>;

function balanceFn(): BalanceFn | undefined {
  const candidate = (paystack as { fetchPaystackBalance?: BalanceFn }).fetchPaystackBalance;
  return typeof candidate === "function" ? candidate : undefined;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPaystackBalance", () => {
  it("reads the GHS row in pesewas and ignores other currencies", async () => {
    const fetchImpl = vi.fn(async () =>
      json({
        status: true,
        data: [
          { currency: "NGN", balance: 10 },
          { currency: "GHS", balance: 250_000 },
        ],
      }),
    );
    const fn = balanceFn();
    const result = fn
      ? await fn("sk_test_unit_placeholder", fetchImpl)
      : ({ ok: false } as const);
    expect(result).toEqual({ ok: true, balancePesewas: 250_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.paystack.co/balance");
    expect(init.method ?? "GET").toBe("GET");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("treats a known zero GHS balance as zero, not as unknown", async () => {
    const fetchImpl = vi.fn(async () => json({ data: [{ currency: "GHS", balance: 0 }] }));
    const fn = balanceFn();
    const result = fn ? await fn("sk_test_unit_placeholder", fetchImpl) : { ok: false as const };
    expect(result).toEqual({ ok: true, balancePesewas: 0 });
  });

  it("returns unknown when the GHS row is missing and does not pretend the balance is zero", async () => {
    const fetchImpl = vi.fn(async () => json({ data: [{ currency: "NGN", balance: 10 }] }));
    const fn = balanceFn();
    const result = fn
      ? await fn("sk_test_unit_placeholder", fetchImpl)
      : { ok: true as const, balancePesewas: 0 };
    expect(result).toEqual({ ok: false });
    expect(result).not.toEqual({ ok: true, balancePesewas: 0 });
  });

  it("returns unknown on a non-200, a bad body, or a thrown fetch", async () => {
    const fn = balanceFn();
    const missing = { ok: true as const, balancePesewas: 0 };
    const non200 = fn
      ? await fn("sk_test_unit_placeholder", vi.fn(async () => json({ message: "no" }, 401)))
      : missing;
    const bad = fn
      ? await fn("sk_test_unit_placeholder", vi.fn(async () => json({ data: { currency: "GHS", balance: "250000" } })))
      : missing;
    const thrown = fn
      ? await fn(
          "sk_test_unit_placeholder",
          vi.fn(async () => {
            throw new Error("network");
          }),
        )
      : missing;
    expect(non200).toEqual({ ok: false });
    expect(bad).toEqual({ ok: false });
    expect(thrown).toEqual({ ok: false });
  });

  it("refuses a live secret before any request", async () => {
    const fetchImpl = vi.fn(async () => json({ data: [{ currency: "GHS", balance: 1 }] }));
    const fn = balanceFn();
    let thrown: unknown = null;
    if (fn) {
      try {
        await fn("sk_" + "live_example", fetchImpl);
      } catch (error) {
        thrown = error;
      }
    }
    expect(thrown).toBeInstanceOf(PaystackModeError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
