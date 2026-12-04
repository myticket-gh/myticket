import { initiateTestTransfer } from "@/lib/payments/paystack";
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
  markSent?: (row: ClaimedTransfer, reference: string, amount: number) => Promise<void>;
  sentTotals?: () => Promise<{ hour: number; day: number }>;
  prepare?: (id: string, chunks: { reference: string; amount: number }[]) => Promise<void>;
  block?: (id: string) => Promise<void>;
  fetchImpl?: typeof fetch;
  secret?: string;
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

async function sendOnce(deps: SendDeps = {}): Promise<{ sent: number }> {
  if (!isPayoutReleaseEnabled()) return { sent: 0 };
  const secret = deps.secret ?? process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { sent: 0 };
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
    if (chunks.length === 0) continue;
    for (const [index, chunk] of chunks.entries()) {
      if (index > 0) await claimChunk(chunk.reference);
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
  }) => ({
    id: row.id,
    amountPesewas: row.amount_pesewas,
    recipientCode: row.recipient_code,
    reference: row.reference,
    attemptNo: row.attempt_no,
    kind: "momo",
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

async function claimChunk(reference: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("claim_transfer_chunk", { p_reference: reference });
}

async function blockInDatabase(id: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("block_transfer", { p_id: id });
}
