import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { planTransferChunks, sendScheduledPayouts } from "@/lib/payments/send-transfers";

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ rpc: (...args: unknown[]) => rpcMock(...args) }),
}));

const secret = "sk_test_unit_placeholder";

type Gate = { paused?: boolean; release_enabled?: boolean } | null;

function gateReply(gate: Gate, error: { message: string } | null = null) {
  rpcMock.mockImplementation(async (fn: string) => {
    if (fn === "payout_release_gate") return { data: gate, error };
    if (fn === "claim_scheduled_transfers") {
      return {
        data: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            amount_pesewas: 40_000,
            recipient_code: "RCP_test_momo",
            reference: "po-014b-send",
            attempt_no: 1,
            recipient_kind: "momo",
          },
        ],
        error: null,
      };
    }
    if (fn === "transfer_sent_totals") return { data: { hour_pesewas: 0, day_pesewas: 0 }, error: null };
    return { data: null, error: null };
  });
}

async function sendWhile(gate: Gate, error: { message: string } | null = null) {
  gateReply(gate, error);
  const posted: string[] = [];
  vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
  const result = await sendScheduledPayouts({
    secret,
    fetchImpl: async (_url, init) => {
      posted.push(String(JSON.parse(String(init?.body)).reference));
      return new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_014b" } }), { status: 200 });
    },
  });
  const calls = rpcMock.mock.calls.map((call) => String(call[0]));
  return { sent: result.sent, claimed: calls.includes("claim_scheduled_transfers"), posted };
}

async function postAfterClaim(
  first: Gate,
  later: { data: Gate; error: { message: string } | null },
  amountPesewas: number,
) {
  let gateCalls = 0;
  rpcMock.mockImplementation(async (fn: string) => {
    if (fn === "payout_release_gate") {
      gateCalls += 1;
      return gateCalls === 1 ? { data: first, error: null } : later;
    }
    if (fn === "claim_scheduled_transfers") {
      return {
        data: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            amount_pesewas: amountPesewas,
            recipient_code: "RCP_test_momo",
            reference: "po-014b-send",
            attempt_no: 1,
            recipient_kind: "momo",
          },
        ],
        error: null,
      };
    }
    if (fn === "claim_transfer_chunk") return { data: true, error: null };
    if (fn === "transfer_sent_totals") return { data: { hour_pesewas: 0, day_pesewas: 0 }, error: null };
    return { data: null, error: null };
  });
  const posted: string[] = [];
  vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
  const result = await sendScheduledPayouts({
    secret,
    fetchImpl: async (_url, init) => {
      posted.push(String(JSON.parse(String(init?.body)).reference));
      return new Response(JSON.stringify({ status: true, data: { transfer_code: "TRF_014b" } }), { status: 200 });
    },
  });
  return { sent: result.sent, posted };
}

function pageSource(rel: string): string {
  const file = path.join(process.cwd(), rel);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

afterEach(() => {
  vi.unstubAllEnvs();
  rpcMock.mockReset();
});

describe("014b admin money tools", () => {
  it("does not claim or post a transfer while the payout gate says payouts are paused", async () => {
    const outcome = await sendWhile({ paused: true, release_enabled: true });
    expect(outcome).toEqual({ sent: 0, claimed: false, posted: [] });
  });

  it("does not claim or post a transfer when the payout gate cannot be read", async () => {
    const missing = await sendWhile(null);
    const broken = await sendWhile(null, { message: "db down" });
    expect({ missing, broken }).toEqual({
      missing: { sent: 0, claimed: false, posted: [] },
      broken: { sent: 0, claimed: false, posted: [] },
    });
  });

  it("does not claim or post a scheduled transfer when the release switch is off", async () => {
    const outcome = await sendWhile({ paused: false, release_enabled: false });
    expect(outcome).toEqual({ sent: 0, claimed: false, posted: [] });
  });

  it("claims and posts a scheduled transfer when the release switch is on and payouts are not paused", async () => {
    const outcome = await sendWhile({ paused: false, release_enabled: true });
    expect(outcome).toEqual({ sent: 1, claimed: true, posted: ["po-014b-send"] });
  });

  it("posts a claimed row and a claimed chunk after the gate would now refuse", async () => {
    const cap = 5_000_000;
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", String(cap));
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", String(cap * 5));
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", String(cap * 10));
    const amount = cap + 1_000_000;
    const reference = "po-014b-send";
    const plan = planTransferChunks({ amountPesewas: amount, sentThisHourPesewas: 0, sentTodayPesewas: 0 });
    const posted = plan.now.map((_, index) => (index === 0 ? reference : `${reference}-${index + 1}`));
    const open = { paused: false, release_enabled: true };
    const paused = await postAfterClaim(open, { data: { paused: true, release_enabled: true }, error: null }, amount);
    const broken = await postAfterClaim(open, { data: null, error: { message: "db down" } }, amount);
    expect(plan.now.length).toBeGreaterThan(1);
    expect({ paused, broken }).toEqual({
      paused: { sent: posted.length, posted },
      broken: { sent: posted.length, posted },
    });
  });

  it("links admin payouts and rules, and those screens do not ask for a recipient or call TOTP a passkey", () => {
    const home = pageSource("src/app/admin/page.tsx");
    const payouts = pageSource("src/app/admin/payouts/page.tsx");
    const rules = pageSource("src/app/admin/rules/page.tsx");
    expect({
      homePayouts: home.includes('href="/admin/payouts"'),
      homeRules: home.includes('href="/admin/rules"'),
      releaseHold: payouts.includes("Release hold"),
      payoutsPage: payouts.includes("ds-page"),
      payoutsRecipient: /<input[^>]*recipient/i.test(payouts),
      payoutsPasskey: /passkey/i.test(payouts),
      pause: rules.includes("Pause all payouts"),
      releaseSwitch: rules.includes("Payout release"),
      rulesPage: rules.includes("ds-page"),
      rulesPasskey: /passkey/i.test(rules),
    }).toEqual({
      homePayouts: true,
      homeRules: true,
      releaseHold: true,
      payoutsPage: true,
      payoutsRecipient: false,
      payoutsPasskey: false,
      pause: true,
      releaseSwitch: true,
      rulesPage: true,
      rulesPasskey: false,
    });
  });
});
