import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/paystack/transfer-approval/route";
import { decideTransferApproval as approve } from "@/lib/payments/transfer-approval";
import { PaystackModeError, initiateTestTransfer, verifyTransfer } from "@/lib/payments/paystack";
import { planTransferChunks, sendScheduledPayouts, settleStuckTransfers } from "@/lib/payments/send-transfers";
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

  it("does not accept a transfer whose amount or currency differs from what we sent", async () => {
    const mismatch = await verifyTransfer(
      "po-amt",
      secret,
      async () =>
        new Response(
          JSON.stringify({ status: true, data: { status: "success", reference: "po-amt", amount: 1, currency: "GHS" } }),
          { status: 200 },
        ),
      { amountPesewas: 40_000 },
    );
    expect(mismatch).toEqual({ ok: false, reason: "mismatch" });
    const currency = await verifyTransfer(
      "po-cur",
      secret,
      async () =>
        new Response(
          JSON.stringify({
            status: true,
            data: { status: "success", reference: "po-cur", amount: 40_000, currency: "NGN" },
          }),
          { status: 200 },
        ),
      { amountPesewas: 40_000 },
    );
    expect(currency).toEqual({ ok: false, reason: "mismatch" });
    const omitted = await verifyTransfer(
      "po-noref",
      secret,
      async () =>
        new Response(
          JSON.stringify({ status: true, data: { status: "success", amount: 40_000, currency: "GHS" } }),
          { status: 200 },
        ),
      { amountPesewas: 40_000 },
    );
    expect(omitted).toEqual({ ok: false, reason: "mismatch" });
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
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "5000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "6000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "50000000");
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

  it("releases a claimed transfer when the cap has no room", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "5000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "6000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "50000000");
    const prepare = vi.fn(async () => undefined);
    const fetchImpl = vi.fn();
    const result = await sendScheduledPayouts({
      claim: async () => [
        {
          id: "t-full",
          amountPesewas: 5_000_000,
          recipientCode: "RCP_test_momo",
          reference: "po-full",
          attemptNo: 1,
          kind: "momo",
        },
      ],
      sentTotals: async () => ({ hour: 6_000_000, day: 0 }),
      prepare,
      fetchImpl,
      secret,
    });
    expect(result.sent).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledWith("t-full", []);
  });

  it("does not send a later chunk when another sender already claimed it", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "5000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "25000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "50000000");
    const posts: string[] = [];
    let claimed = false;
    const claimChunk = async () => {
      if (claimed) return false;
      claimed = true;
      return true;
    };
    const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) => {
      posts.push(String(JSON.parse(String(init?.body)).reference));
      return new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_chunk" } }), { status: 200 });
    };
    const row = {
      id: "t-split",
      amountPesewas: 6_000_000,
      recipientCode: "RCP_test_momo",
      reference: "po-split",
      attemptNo: 1,
      kind: "momo" as const,
    };
    await Promise.all([
      sendScheduledPayouts({ claim: async () => [row], claimChunk, markSent: async () => undefined, fetchImpl, secret }),
      sendScheduledPayouts({ claim: async () => [row], claimChunk, markSent: async () => undefined, fetchImpl, secret }),
    ]);
    expect(posts.filter((reference) => reference === "po-split-2")).toHaveLength(1);
  });

  it("stores the remainder for the next window", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "5000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "6000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "50000000");
    const prepare = vi.fn(async () => undefined);
    await sendScheduledPayouts({
      claim: async () => [
        {
          id: "t-rest",
          amountPesewas: 12_000_000,
          recipientCode: "RCP_test_momo",
          reference: "po-rest",
          attemptNo: 1,
          kind: "bank",
        },
      ],
      sentTotals: async () => ({ hour: 0, day: 0 }),
      prepare,
      markSent: async () => undefined,
      fetchImpl: async () => new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_rest" } }), { status: 200 }),
      secret,
    });
    expect(prepare).toHaveBeenCalledWith("t-rest", [
      { reference: "po-rest", amount: 5_000_000 },
      { reference: "po-rest-2", amount: 1_000_000 },
      { reference: "po-rest-next", amount: 6_000_000 },
    ]);
  });

  it("settles a stuck sending transfer from Paystack without sending it again", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const apply = vi.fn(async () => undefined);
    const sent = vi.fn();
    const result = await settleStuckTransfers({
      list: async () => [{ reference: "po-stuck", amountPesewas: 40_000 }],
      verify: async () => ({ ok: true as const, status: "success", reference: "po-stuck" }),
      apply,
      send: sent,
    });
    expect(result.settled).toBe(1);
    expect(apply).toHaveBeenCalledWith("po-stuck", "success");
    expect(sent).not.toHaveBeenCalled();
  });

  it("leaves a stuck transfer pending when Paystack still has not decided", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const apply = vi.fn(async () => undefined);
    const result = await settleStuckTransfers({
      list: async () => [{ reference: "po-wait", amountPesewas: 40_000 }],
      verify: async () => ({ ok: true as const, status: "pending", reference: "po-wait" }),
      apply,
    });
    expect(result.settled).toBe(0);
    expect(apply).not.toHaveBeenCalled();
  });

  it("counts a pending verify as one stuck failure and does not send or apply it", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const noteFailure = vi.fn(async () => undefined);
    const apply = vi.fn(async () => undefined);
    const send = vi.fn(async () => undefined);
    const result = await settleStuckTransfers({
      list: async () => [{ reference: "po-pending", amountPesewas: 40_000 }],
      verify: async () => ({ ok: true as const, status: "pending", reference: "po-pending" }),
      noteFailure,
      apply,
      send,
    });
    expect(result.settled).toBe(0);
    expect(noteFailure).toHaveBeenCalledTimes(1);
    expect(noteFailure).toHaveBeenCalledWith("po-pending");
    expect(apply).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("counts an unrecognised verify status as one stuck failure and does not send or apply it", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const noteFailure = vi.fn(async () => undefined);
    const apply = vi.fn(async () => undefined);
    const send = vi.fn(async () => undefined);
    const result = await settleStuckTransfers({
      list: async () => [{ reference: "po-unknown", amountPesewas: 40_000 }],
      verify: async () => ({ ok: true as const, status: "queued", reference: "po-unknown" }),
      noteFailure,
      apply,
      send,
    });
    expect(result.settled).toBe(0);
    expect(noteFailure).toHaveBeenCalledTimes(1);
    expect(noteFailure).toHaveBeenCalledWith("po-unknown");
    expect(apply).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("does not send again when Paystack cannot verify a stuck transfer", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const noteFailure = vi.fn(async () => undefined);
    const send = vi.fn();
    const apply = vi.fn(async () => undefined);
    await settleStuckTransfers({
      list: async () => [{ reference: "po-missing", amountPesewas: 40_000 }],
      verify: async () => ({ ok: false as const, reason: "verify_failed" }),
      noteFailure,
      apply,
      send,
    });
    await settleStuckTransfers({
      list: async () => [{ reference: "po-throw", amountPesewas: 40_000 }],
      verify: async () => {
        throw new Error("paystack down");
      },
      noteFailure,
      apply,
      send,
    });
    expect(noteFailure).toHaveBeenCalledWith("po-missing");
    expect(noteFailure).toHaveBeenCalledWith("po-throw");
    expect(apply).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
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
