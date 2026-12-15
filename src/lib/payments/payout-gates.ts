/** Decision order of `public.release_event_payout` in
 * `supabase/migrations/20251204160000_payout_release_switch_blocks_send.sql`.
 * The SQL function is the live gate. This mirror is what `docs/money-flow.md` tests.
 */

const HOUR_MS = 60 * 60 * 1000;
const WAIT_MS = 72 * HOUR_MS;
const BANK_MIN_PESEWAS = 100_000;
const CARRY_PESEWAS = 1_000;
const QR_PERCENT = 30;

export type PayoutFacts = {
  eventFound: boolean;
  alreadyReleased: boolean;
  paused: boolean;
  releaseEnabled: boolean;
  frozen: boolean;
  payoutMode: "hold_transfer" | "split_next_day";
  cancelled: boolean;
  openDateChange: boolean;
  endsAtMs: number | null;
  nowMs: number;
  openRefund: boolean;
  paidTickets: number;
  admittedQrScans: number;
  ghanaCard: boolean;
  accountVerified: boolean;
  nameMatches: boolean;
  accountChangedInsideWindow: boolean;
  heldPesewas: number;
  debtPesewas: number;
  accountKind: "momo" | "bank";
};

export type PayoutDecision =
  | { decision: "release"; reason: "ok"; already: boolean }
  | { decision: "hold"; reason: "payouts_paused" | "release_switch_off" | "payouts_frozen" }
  | {
      decision: "review";
      reason:
        | "not_ended"
        | "split_disabled"
        | "cancelled"
        | "open_date_change_window"
        | "too_soon"
        | "open_refund"
        | "qr_share"
        | "no_ghana_card"
        | "account_pending"
        | "name_mismatch"
        | "account_change_window"
        | "bank_minimum";
    }
  | { decision: "carry"; reason: "carry" };

type ReviewReason = Extract<PayoutDecision, { decision: "review" }>["reason"];

function reviewReason(facts: PayoutFacts): ReviewReason | null {
  if (facts.payoutMode === "split_next_day") return "split_disabled";
  if (facts.cancelled) return "cancelled";
  if (facts.openDateChange) return "open_date_change_window";
  if (facts.endsAtMs == null || facts.endsAtMs > facts.nowMs) return "not_ended";
  if (facts.endsAtMs > facts.nowMs - WAIT_MS) return "too_soon";
  if (facts.openRefund) return "open_refund";
  if (facts.paidTickets === 0 || facts.admittedQrScans * 100 < facts.paidTickets * QR_PERCENT) return "qr_share";
  if (!facts.ghanaCard) return "no_ghana_card";
  if (!facts.accountVerified) return "account_pending";
  if (!facts.nameMatches) return "name_mismatch";
  if (facts.accountChangedInsideWindow) return "account_change_window";
  return null;
}

export function payoutDecision(facts: PayoutFacts): PayoutDecision {
  if (!facts.eventFound) return { decision: "review", reason: "not_ended" };
  if (facts.alreadyReleased) return { decision: "release", reason: "ok", already: true };
  if (facts.paused) return { decision: "hold", reason: "payouts_paused" };
  if (!facts.releaseEnabled) return { decision: "hold", reason: "release_switch_off" };
  if (facts.frozen) return { decision: "hold", reason: "payouts_frozen" };

  const reason = reviewReason(facts);
  if (reason) return { decision: "review", reason };

  const debt = Math.max(facts.debtPesewas, 0);
  const net = facts.heldPesewas - Math.min(debt, facts.heldPesewas);
  if (facts.heldPesewas < CARRY_PESEWAS) return { decision: "carry", reason: "carry" };
  if (facts.accountKind === "bank" && net > 0 && net <= BANK_MIN_PESEWAS) {
    return { decision: "review", reason: "bank_minimum" };
  }
  return { decision: "release", reason: "ok", already: false };
}

export function readyPayoutFacts(nowMs: number): PayoutFacts {
  return {
    eventFound: true,
    alreadyReleased: false,
    paused: false,
    releaseEnabled: true,
    frozen: false,
    payoutMode: "hold_transfer",
    cancelled: false,
    openDateChange: false,
    endsAtMs: nowMs - WAIT_MS - HOUR_MS,
    nowMs,
    openRefund: false,
    paidTickets: 10,
    admittedQrScans: 4,
    ghanaCard: true,
    accountVerified: true,
    nameMatches: true,
    accountChangedInsideWindow: false,
    heldPesewas: 200_000,
    debtPesewas: 0,
    accountKind: "momo",
  };
}
