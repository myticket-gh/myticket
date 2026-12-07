import { NextResponse } from "next/server";

import { verifyAndMark } from "@/lib/checkout/server";
import { retryFailedRefunds } from "@/lib/payments/refund-retry";
import { fetchPaystackBalance } from "@/lib/payments/paystack";
import { isPayoutReleaseEnabled } from "@/lib/payments/paystack-transfer-limits";
import { sendScheduledPayouts, settleStuckTransfers } from "@/lib/payments/send-transfers";
import { bearerMatches } from "@/lib/security/bearer";
import { createServiceClient } from "@/lib/supabase/server";
import { sweepExpiredOutboxLeases } from "@/lib/worker/sweep-outbox";
import { deliverTicketEmail } from "@/lib/tickets/mail";
import { queueDayOfNudges } from "@/lib/tickets/nudge";
import { deliverRefundDetailsNotices } from "@/lib/refund-details/deliver";
import { deliverWhatsappOutbox } from "@/lib/whatsapp/deliver";
import { queueHoldWarnings } from "@/lib/whatsapp/hold";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data?: unknown; error?: { message?: string } | null }>;
};

/** Once a day, from the cron path. A lost claim waits for the next minute. */
async function runDailyPaystackBalanceCheck(supabase: RpcClient) {
  try {
    const claim = await supabase.rpc("claim_daily_paystack_balance");
    const data = claim.data;
    const claimed =
      Boolean(data) &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      (data as { claimed?: unknown }).claimed === true;
    if (!claimed) return;
    const attemptId =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as { attempt_id?: unknown }).attempt_id
        : null;
    let ok = false;
    let balance: number | null = null;
    try {
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (secret) {
        const result = await fetchPaystackBalance(secret);
        if (result.ok) {
          ok = true;
          balance = result.balancePesewas;
        }
      }
    } catch {
      ok = false;
      balance = null;
    }
    await supabase.rpc("finish_daily_paystack_balance", {
      p_ok: ok,
      p_balance_pesewas: balance,
      p_error: ok ? null : "unknown",
      p_attempt: typeof attemptId === "string" ? attemptId : null,
    });
  } catch {
    /* The next minute claims again if this one did not finish. */
  }
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createServiceClient();
  if (!supabase) {
    await queueHoldWarnings();
    await queueDayOfNudges();
    await deliverTicketEmail();
    await deliverWhatsappOutbox();
    return NextResponse.json({ ok: true, heartbeatId: "dry-run-no-db" });
  }

  const { data, error } = await supabase
    .from("worker_heartbeats")
    .insert({ source: "minute_worker", metadata: { ok: true } })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  let sweepError: string | null = null;
  try {
    await sweepExpiredOutboxLeases((fn) => supabase.rpc(fn));
    await supabase.rpc("expire_checkout_holds");
    const pending = await supabase.rpc("list_pending_payment_refs");
    const refs = Array.isArray(pending.data) ? pending.data : [];
    for (const row of refs) {
      const reference = typeof row === "string" ? row : row && typeof row === "object" && "reference" in row ? String(row.reference) : "";
      if (!reference || !process.env.PAYSTACK_SECRET_KEY) continue;
      await verifyAndMark(reference);
    }
    await supabase.rpc("close_expired_date_change_windows");
    await retryFailedRefunds();
    await queueHoldWarnings();
    await queueDayOfNudges();
    await deliverTicketEmail();
    await deliverWhatsappOutbox();
    if (isPayoutReleaseEnabled()) {
      await supabase.rpc("release_due_payouts");
      await supabase.rpc("queue_daily_transfer_email");
      await sendScheduledPayouts();
      await settleStuckTransfers();
    }
    await runDailyPaystackBalanceCheck(supabase);
    try {
      await deliverRefundDetailsNotices(supabase);
    } catch {
      /* A sender failure must not fail the minute or hide the heartbeat. */
    }
  } catch (err) {
    sweepError = err instanceof Error ? err.message : "sweep_failed";
  }

  try {
    await supabase.rpc("auto_approve_limit_requests", { p_limit: 5 });
  } catch {
    /* A limit-rule failure must not fail the minute or hide the heartbeat. */
  }
  try {
    await supabase.rpc("queue_limit_auto_daily_summary");
  } catch {
    /* The daily summary waits for the next minute. */
  }

  if (sweepError) {
    return NextResponse.json({ ok: false, error: sweepError }, { status: 500 });
  }

  return NextResponse.json({ ok: true, heartbeatId: data.id });
}