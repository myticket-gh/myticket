import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/paystack/transfer-approval/route";
import { decideTransferApproval as approve } from "@/lib/payments/transfer-approval";
import { PaystackModeError, initiateTestTransfer } from "@/lib/payments/paystack";
import { planTransferChunks, sendScheduledPayouts } from "@/lib/payments/send-transfers";
import { payoutReleaseCopy } from "@/components/organizer/payout-release-copy";

const secret = "sk_test_unit_placeholder";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Paystack test transfers", () => {
  it("initiates one test-mode transfer to the recipient with that attempt's reference", async () => {
    const seen: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    const result = await initiateTestTransfer(
      { amountPesewas: 40_000, recipientCode: "RCP_test_momo", reference: "po-attempt-a" },
      secret,
      async (url, init) => {
        seen.push({
          url: String(url),
          body: JSON.parse(String(init?.body)),
          auth: String((init?.headers as Record<string, string>).Authorization),
        });
        return new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_test" } }), { status: 200 });
      },
    );
    expect(result).toEqual({ ok: true, transferCode: "TRF_test" });
    expect(seen).toEqual([
      {
        url: "https://api.paystack.co/transfer",
        auth: `Bearer ${secret}`,
        body: {
          source: "balance",
          amount: 40_000,
          recipient: "RCP_test_momo",
          reference: "po-attempt-a",
          currency: "GHS",
          reason: "My Ticket payout",
        },
      },
    ]);
  });

  it("refuses a live secret before any transfer request", async () => {
    const fetchImpl = vi.fn();
    await expect(
      initiateTestTransfer(
        { amountPesewas: 100, recipientCode: "RCP_x", reference: "po-live" },
        "sk_" + "live_nope",
        fetchImpl,
      ),
    ).rejects.toBeInstanceOf(PaystackModeError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("splits a payout above the env per-transfer cap and stops at the hourly cap", () => {
    vi.stubEnv("PAYSTACK_TRANSFER_MAX_PESOWAS", "5000000");
    vi.stubEnv("PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "6000000");
    vi.stubEnv("PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "50000000");
    expect(
      planTransferChunks({ amountPesewas: 12_000_000, sentThisHourPesewas: 0, sentTodayPesewas: 0 }),
    ).toEqual({ now: [5_000_000, 1_000_000], remainder: 6_000_000 });
  });

  it("sends a claimed transfer once even when the job and an admin hook run together", async () => {
    const posts: string[] = [];
    let claimed = false;
    const claim = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (claimed) return [];
      claimed = true;
      return [
        {
          id: "t1",
          amountPesewas: 40_000,
          recipientCode: "RCP_test_momo",
          reference: "po-once",
          attemptNo: 1,
          kind: "momo" as const,
        },
      ];
    };
    const markSent = vi.fn(async () => undefined);
    const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) => {
      posts.push(String(JSON.parse(String(init?.body)).reference));
      return new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_once" } }), { status: 200 });
    };
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    const [first, second] = await Promise.all([
      sendScheduledPayouts({ claim, markSent, fetchImpl, secret }),
      sendScheduledPayouts({ claim, markSent, fetchImpl, secret }),
    ]);
    expect(posts).toEqual(["po-once"]);
    expect(first.sent + second.sent).toBe(1);
    expect(markSent).toHaveBeenCalledTimes(1);
  });
});

describe("transfer approval URL", () => {
  it("keeps the HTTP route blocked when the body is not JSON", async () => {
    const res = await POST(
      new Request("http://localhost/api/paystack/transfer-approval", { method: "POST", body: "{" }),
    );
    expect(res.status).not.toBe(200);
  });

  it("returns 200 only when the scheduled row matches, and 400 with an owner alert otherwise", async () => {
    const alerts: string[] = [];
    const decide = vi.fn(async (input: { reference: string }) => {
      if (input.reference === "po-ok") return { ok: true, reason: "approved", status: 200 };
      return { ok: false, reason: "rejected", status: 400 };
    });
    const approved = await approve(
      new Request("http://localhost/api/paystack/transfer-approval", {
        method: "POST",
        body: JSON.stringify({
          reference: "po-ok",
          amount: 40_000,
          recipient: "RCP_test_momo",
          organizer_id: "44444444-4444-4444-4444-444444444444",
        }),
      }),
      { decide, alert: async () => undefined },
    );
    const rejected = await approve(
      new Request("http://localhost/api/paystack/transfer-approval", {
        method: "POST",
        body: JSON.stringify({
          reference: "po-forged",
          amount: 40_000,
          recipient: "RCP_test_momo",
          organizer_id: "44444444-4444-4444-4444-444444444444",
        }),
      }),
      {
        decide,
        alert: async (reference: string) => {
          alerts.push(reference);
        },
      },
    );
    expect(approved.status).toBe(200);
    expect(rejected.status).toBe(400);
    expect(alerts).toEqual(["po-forged"]);
  });

  it("does not approve when the decider is down", async () => {
    const res = await approve(
      new Request("http://localhost/api/paystack/transfer-approval", {
        method: "POST",
        body: JSON.stringify({
          reference: "po-ok",
          amount: 40_000,
          recipient: "RCP_test_momo",
          organizer_id: "44444444-4444-4444-4444-444444444444",
        }),
      }),
      { decide: async () => { throw new Error("db down"); }, alert: async () => undefined },
    );
    expect(res.status).not.toBe(200);
  });
});

describe("payout release screens", () => {
  it("states the organiser copy for payout sent, a failed transfer, debt, and a refund in progress", () => {
    const copy = payoutReleaseCopy();
    expect(copy.historyStatuses).toEqual(["Held", "Paid", "In review", "Recovered"]);
    expect(copy.failed.heading).toBe("Your payout didn't go through");
    expect(copy.failed.alert).toBe(true);
    expect(copy.debt.payBackFee).toBe("to confirm");
    expect(copy.refund.heading).toBe("Refund in progress");
    expect(copy.refund.body).toContain("within 14 working days after your refund is approved");
    expect(copy.refund.body.toLowerCase()).not.toContain("card");
    expect(copy.debt.salesPaused.toLowerCase()).not.toContain("waitlist");
    expect(copy.sent.amount).toBe("GH¢ 2,750.00");
    expect(copy.sent.reference).toBe("MT-PO-7Q2K");
    expect(copy.buyerContact).toBe(false);
  });
});
