import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/internal/minute-worker/route";
import { loadPayoutHistory } from "@/lib/organizer/money";
import { paystackSignature } from "@/lib/payments/paystack";
import { handlePaystackWebhook } from "@/lib/payments/webhook";

const rpcCalls = vi.hoisted(() => [] as string[]);
const outboxInserts = vi.hoisted(() => [] as { channel?: string; template_id?: string }[]);
const eventMoney = vi.hoisted(() => ({
  value: {
    ok: true,
    held_pesewas: 0,
    tickets_sold: 10,
    reconcile_mismatch: false,
    paid_out_pesewas: 0,
    in_review_pesewas: 0,
  } as Record<string, number | boolean>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: (table: string) => ({
      insert: (payload: { channel?: string; template_id?: string }) => {
        if (table === "outbox_messages") outboxInserts.push(payload);
        return {
          select: () => ({
            single: async () => ({ data: { id: "hb-test" }, error: null }),
          }),
        };
      },
    }),
    rpc: async (fn: string) => {
      rpcCalls.push(fn);
      return { data: [], error: null };
    },
  }),
  createClient: async () => ({
    rpc: async (fn: string) => {
      rpcCalls.push(fn);
      if (fn === "organizer_event_money") return { data: eventMoney.value, error: null };
      return { data: null, error: { message: "unexpected" } };
    },
  }),
}));

const secret = "sk_test_unit_placeholder";

function signed(body: string) {
  return { rawBody: body, signature: paystackSignature(body, secret), secret };
}

function transferBody(event: string, status: string) {
  return JSON.stringify({
    event,
    data: { id: 91, reference: "po-attempt-1", status, amount: 40_000 },
  });
}

afterEach(() => {
  rpcCalls.length = 0;
  outboxInserts.length = 0;
  vi.unstubAllEnvs();
});

async function postWorker() {
  return POST(
    new Request("http://localhost/api/internal/minute-worker", {
      method: "POST",
      headers: { Authorization: "Bearer test-secret" },
    }),
  );
}

describe("payout release flag and transfer webhooks", () => {
  it("does not run release or post a transfer when the flag is off", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const res = await POST(
      new Request("http://localhost/api/internal/minute-worker", {
        method: "POST",
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(rpcCalls).not.toContain("release_due_payouts");
  });

  it("runs release when the flag is on", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const res = await POST(
      new Request("http://localhost/api/internal/minute-worker", {
        method: "POST",
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(rpcCalls).toContain("release_due_payouts");
  });

  it("asks the release job to queue the daily owner transfer email", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    expect((await postWorker()).status).toBe(200);
    const queued = rpcCalls.filter((fn) => fn === "queue_daily_transfer_email");
    const mailed = outboxInserts.filter(
      (row) => row.channel === "email" && row.template_id === "daily_transfer_list",
    );
    expect(queued.length + mailed.length).toBeGreaterThan(0);
  });

  it("verifies transfer.success instead of ignoring it", async () => {
    const seen: string[] = [];
    const res = await handlePaystackWebhook({
      ...signed(transferBody("transfer.success", "success")),
      remember: async () => "new",
      verify: async (reference) => {
        seen.push(reference);
        return { ok: true, reference, amountPesewas: 40_000, currency: "GHS", status: "success" };
      },
      markPaid: async () => ({ ok: false, result: "not_a_charge" }),
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ transfer: "success" });
    expect(seen).toEqual(["po-attempt-1"]);
  });

  it("verifies transfer.failed and transfer.reversed", async () => {
    for (const [event, status, transfer] of [
      ["transfer.failed", "failed", "failed"],
      ["transfer.reversed", "reversed", "reversed"],
    ] as const) {
      const seen: string[] = [];
      const res = await handlePaystackWebhook({
        ...signed(transferBody(event, status)),
        remember: async () => "new",
        verify: async (reference) => {
          seen.push(reference);
          return { ok: false, reason: status };
        },
        markPaid: async () => ({ ok: false, result: "not_a_charge" }),
      });
      expect(res.status, event).toBe(200);
      expect(res.body, event).toMatchObject({ transfer });
      expect(seen, event).toEqual(["po-attempt-1"]);
    }
  });

  it("does not retry a transfer that verify still calls pending", async () => {
    const res = await handlePaystackWebhook({
      ...signed(transferBody("transfer.success", "pending")),
      remember: async () => "new",
      verify: async () => ({ ok: false, reason: "pending" }),
      markPaid: async () => ({ ok: false, result: "not_a_charge" }),
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ transfer: "pending", retry: false });
  });

  it("applies the verified status when the webhook event does not match", async () => {
    const res = await handlePaystackWebhook({
      ...signed(transferBody("transfer.success", "success")),
      remember: async () => "new",
      verify: async (reference) => ({ ok: false, reason: "failed", reference }),
      markPaid: async () => ({ ok: false, result: "not_a_charge" }),
    });
    expect(res.body).toMatchObject({ transfer: "failed" });
  });

  it("does not treat a failed transfer verify as paid", async () => {
    const res = await handlePaystackWebhook({
      ...signed(transferBody("transfer.success", "success")),
      remember: async () => "new",
      verify: async () => ({ ok: false, reason: "mismatch" }),
      markPaid: async () => ({ ok: false, result: "not_a_charge" }),
    });
    expect(res.status).not.toBe(200);
    expect(res.body).not.toMatchObject({ transfer: "success" });
  });
});

describe("money tab payout state", () => {
  const event = {
    id: "66666666-6666-6666-6666-666666666666",
    title: "Accra Night",
    startsAt: "2026-01-01T20:00:00.000Z",
    endsAt: "2026-01-02T01:00:00.000Z",
    status: "ended",
  };

  it("shows paid when the event money has been paid out", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    eventMoney.value = {
      ok: true,
      held_pesewas: 0,
      tickets_sold: 10,
      reconcile_mismatch: false,
      paid_out_pesewas: 40_000,
      in_review_pesewas: 0,
    };
    const rows = await loadPayoutHistory("44444444-4444-4444-4444-444444444444", [event]);
    expect(rows[0]?.status).toBe("paid");
    expect(rows[0]?.displayPesewas).toBe(40_000);
    expect(rows[0]?.heldPesewas).toBe(0);
  });

  it("shows in review when the payout is held for the owner", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    eventMoney.value = {
      ok: true,
      held_pesewas: 40_000,
      tickets_sold: 10,
      reconcile_mismatch: false,
      paid_out_pesewas: 0,
      in_review_pesewas: 40_000,
    };
    const rows = await loadPayoutHistory("44444444-4444-4444-4444-444444444444", [event]);
    expect(rows[0]?.status).toBe("in_review");
  });

  it("shows recovered from the debt credit on the release, not a fixture", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    eventMoney.value = {
      ok: true,
      held_pesewas: 0,
      tickets_sold: 1,
      reconcile_mismatch: false,
      paid_out_pesewas: 0,
      in_review_pesewas: 0,
      recovered_pesewas: 25_000,
    };
    const rows = await loadPayoutHistory("44444444-4444-4444-4444-444444444444", [event]);
    expect(rows[0]?.status).toBe("recovered");
    expect(rows[0]?.displayPesewas).toBe(25_000);
  });
});
