import { requirePaystackSecret } from "@/lib/env/myticket";
import { initiateTestTransfer, verifyTransfer } from "@/lib/payments/paystack";
import { getPaystackTransferLimits, isPayoutReleaseEnabled } from "@/lib/payments/paystack-transfer-limits";
import { createServiceClient } from "@/lib/supabase/server";

export type ClaimedTransfer = {
  id: string;
  amountPesewas: number;
  recipientCode: string;
  reference: string;
  attemptNo: number;
  kind: "momo" | "bank";
};

type SendDeps = {
  claim?: () => Promise<ClaimedTransfer[]>;
  claimChunk?: (reference: string) => Promise<boolean>;
  markSent?: (row: ClaimedTransfer, reference: string, amount: number) => Promise<void>;
  sentTotals?: () => Promise<{ hour: number; day: number }>;
  prepare?: (id: string, chunks: { reference: string; amount: number }[]) => Promise<void>;
  block?: (id: string) => Promise<void>;
  fetchImpl?: typeof fetch;
  secret?: string;
};

type StuckDeps = {
  list?: () => Promise<{ reference: string; amountPesewas: number }[]>;
  verify?: (
    reference: string,
    amountPesewas: number,
  ) => Promise<{ ok: true; status: string; reference: string } | { ok: false; reason: string }>;
  apply?: (reference: string, outcome: string) => Promise<void>;
  hold?: (reference: string) => Promise<void>;
  noteFailure?: (reference: string) => Promise<void>;
  send?: () => Promise<void>;
};

let chain: Promise<unknown> = Promise.resolve();

/** Chunks come from the env caps. Nothing is hardcoded here. */
export function planTransferChunks(input: {
  amountPesewas: number;
  sentThisHourPesewas: number;
  sentTodayPesewas: number;
}): { now: number[]; remainder: number } {
  const limits = getPaystackTransferLimits();
  const ready: number[] = [];
  let left = input.amountPesewas;
  let hour = input.sentThisHourPesewas;
  let usedToday = input.sentTodayPesewas;
  while (left > 0) {
    const room = Math.min(limits.maxPesowas, limits.hourlyMaxPesowas - hour, limits.dailyMaxPesowas - usedToday, left);
    if (room <= 0) break;
    ready.push(room);
    left -= room;
    hour += room;
    usedToday += room;
  }
  return { now: ready, remainder: left };
}

type ReleaseGate = { paused: boolean; releaseEnabled: boolean };

/** Fail closed. Missing, unreadable, paused, or a switch that is not true does not send. */
async function readReleaseGate(): Promise<ReleaseGate | null> {
  const supabase = createServiceClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("payout_release_gate");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const paused = (data as { paused?: unknown }).paused;
  const releaseEnabled = (data as { release_enabled?: unknown }).release_enabled;
  if (typeof paused !== "boolean" || typeof releaseEnabled !== "boolean") return null;
  return { paused, releaseEnabled };
}

function gateAllowsSend(gate: ReleaseGate | null): boolean {
  return gate?.paused === false && gate.releaseEnabled === true;
}

async function sendOnce(deps: SendDeps = {}): Promise<{ sent: number }> {
  if (!isPayoutReleaseEnabled()) return { sent: 0 };
  const secret = deps.secret ?? requirePaystackSecret();
  if (!secret) return { sent: 0 };
  // An injected claim is the unit seam used by chunk tests. Production reads the gate once, before the claim.
  // A row the claim already returned is posted. A second read would leave it 'sending' with nothing sent.
  const fromDatabase = !deps.claim;
  if (fromDatabase && !gateAllowsSend(await readReleaseGate())) return { sent: 0 };
  const claim = deps.claim ?? claimFromDatabase;
  const rows = await claim();
  const totals = deps.sentTotals ? await deps.sentTotals() : await totalsFromDatabase();
  let hour = totals.hour;
  let day = totals.day;
  let sent = 0;
  for (const row of rows) {
    const plan = planTransferChunks({
      amountPesewas: row.amountPesewas,
      sentThisHourPesewas: hour,
      sentTodayPesewas: day,
    });
    if (plan.now.length === 0) {
      if (deps.prepare) await deps.prepare(row.id, []);
      else await prepareInDatabase(row.id, []);
      continue;
    }
    const chunks = plan.now.map((amount, index) => ({
      reference: index === 0 ? row.reference : `${row.reference}-${index + 1}`,
      amount,
    }));
    const stored =
      plan.remainder > 0
        ? [...chunks, { reference: `${row.reference}-next`, amount: plan.remainder }]
        : chunks;
    if (deps.prepare) await deps.prepare(row.id, stored);
    else if (stored.length !== 1 || stored[0]?.amount !== row.amountPesewas) {
      await prepareInDatabase(row.id, stored);
    }
    for (const [index, chunk] of chunks.entries()) {
      if (index > 0) {
        const won = deps.claimChunk ? await deps.claimChunk(chunk.reference) : await claimChunk(chunk.reference);
        if (!won) continue;
        // claim_transfer_chunk already applied the gate. A true result is posted; do not read the gate again.
      }
      try {
        const result = await initiateTestTransfer(
          { amountPesewas: chunk.amount, recipientCode: row.recipientCode, reference: chunk.reference },
          secret,
          deps.fetchImpl,
        );
        if (!result.ok) {
          if (deps.block) await deps.block(row.id);
          else await blockInDatabase(row.id);
          return { sent };
        }
      } catch {
        if (deps.block) await deps.block(row.id);
        else await blockInDatabase(row.id);
        return { sent };
      }
      if (deps.markSent) await deps.markSent(row, chunk.reference, chunk.amount);
      else await markInDatabase(chunk.reference);
      hour += chunk.amount;
      day += chunk.amount;
      sent += 1;
    }
  }
  return { sent };
}

/** Job and admin hook share this chain, and the database claim lock, so one Transfer is sent. */
export function sendScheduledPayouts(deps: SendDeps = {}): Promise<{ sent: number }> {
  const run = chain.then(() => sendOnce(deps));
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Re-check transfers left in 'sending'. Verifies with Paystack and does not send a second Transfer. */
export async function settleStuckTransfers(deps: StuckDeps = {}): Promise<{ settled: number }> {
  if (!isPayoutReleaseEnabled()) return { settled: 0 };
  const secret = deps.verify ? undefined : requirePaystackSecret();
  if (!secret && !deps.verify) return { settled: 0 };
  const rows = deps.list ? await deps.list() : await listStuckFromDatabase();
  let settled = 0;
  for (const row of rows) {
    let verified: { ok: true; status: string; reference: string } | { ok: false; reason: string };
    try {
      verified = deps.verify
        ? await deps.verify(row.reference, row.amountPesewas)
        : await verifyTransfer(row.reference, secret ?? "", fetch, { amountPesewas: row.amountPesewas });
    } catch {
      if (deps.noteFailure) await deps.noteFailure(row.reference);
      else await noteStuckFailure(row.reference);
      continue;
    }
    if (!verified.ok) {
      if (verified.reason === "mismatch") {
        if (deps.hold) await deps.hold(row.reference);
        else await holdMismatch(row.reference);
      } else if (verified.reason === "verify_failed" || verified.reason === "not_found") {
        if (deps.noteFailure) await deps.noteFailure(row.reference);
        else await noteStuckFailure(row.reference);
      }
      continue;
    }
    if (verified.status !== "success" && verified.status !== "failed" && verified.status !== "reversed") {
      if (deps.noteFailure) await deps.noteFailure(row.reference);
      else await noteStuckFailure(row.reference);
      continue;
    }
    if (deps.apply) await deps.apply(row.reference, verified.status);
    else await applyInDatabase(row.reference, verified.status);
    settled += 1;
  }
  return { settled };
}

async function claimFromDatabase(): Promise<ClaimedTransfer[]> {
  const supabase = createServiceClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("claim_scheduled_transfers");
  if (error || !Array.isArray(data)) return [];
  return data.map((row: {
    id: string;
    amount_pesewas: number;
    recipient_code: string;
    reference: string;
    attempt_no: number;
    recipient_kind?: string;
  }) => ({
    id: row.id,
    amountPesewas: row.amount_pesewas,
    recipientCode: row.recipient_code,
    reference: row.reference,
    attemptNo: row.attempt_no,
    kind: row.recipient_kind === "bank" ? "bank" : "momo",
  }));
}

async function totalsFromDatabase(): Promise<{ hour: number; day: number }> {
  const supabase = createServiceClient();
  if (!supabase) return { hour: 0, day: 0 };
  const { data } = await supabase.rpc("transfer_sent_totals");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    hour: row?.hour_pesewas ?? 0,
    day: row?.day_pesewas ?? 0,
  };
}

async function prepareInDatabase(id: string, chunks: { reference: string; amount: number }[]) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("prepare_transfer_chunks", { p_id: id, p_chunks: chunks });
}

async function markInDatabase(reference: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("mark_transfer_sent", { p_reference: reference });
}

async function claimChunk(reference: string): Promise<boolean> {
  const supabase = createServiceClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("claim_transfer_chunk", { p_reference: reference });
  if (error) return false;
  return data === true;
}

async function listStuckFromDatabase(): Promise<{ reference: string; amountPesewas: number }[]> {
  const supabase = createServiceClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("list_stuck_transfers");
  if (error || !Array.isArray(data)) return [];
  return data.flatMap((row: { reference?: string; amount_pesewas?: number }) => {
    if (!row.reference) return [];
    return [{ reference: row.reference, amountPesewas: Number(row.amount_pesewas ?? 0) }];
  });
}

async function applyInDatabase(reference: string, outcome: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("apply_transfer_result", { p_reference: reference, p_outcome: outcome });
}

async function noteStuckFailure(reference: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("note_stuck_verify_failure", { p_reference: reference });
}

async function holdMismatch(reference: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("hold_transfer_mismatch", { p_reference: reference });
}

async function blockInDatabase(id: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("block_transfer", { p_id: id });
}
