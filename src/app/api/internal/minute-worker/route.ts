import { NextResponse } from "next/server";

import { verifyAndMark } from "@/lib/checkout/server";
import { isConfigMissing, readPaystackSecret } from "@/lib/env/myticket";
import { retryFailedRefunds } from "@/lib/payments/refund-retry";
import { fetchPaystackBalance } from "@/lib/payments/paystack";
import { isPayoutReleaseEnabled } from "@/lib/payments/paystack-transfer-limits";
import { sendScheduledPayouts, settleStuckTransfers } from "@/lib/payments/send-transfers";
import { bearerMatches } from "@/lib/security/bearer";
import { rpcDynamic } from "@/lib/supabase/rpc-dynamic";
import { asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { createServiceClient, type SupabaseDbClient } from "@/lib/supabase/server";
import { issueTickets } from "@/lib/tickets/issue";
import { sweepExpiredOutboxLeases } from "@/lib/worker/sweep-outbox";
import { deliverTicketEmail } from "@/lib/tickets/mail";
import { queueDayOfNudges } from "@/lib/tickets/nudge";
import { deliverRefundDetailsNotices } from "@/lib/refund-details/deliver";
import { deliverWhatsappOutbox } from "@/lib/whatsapp/deliver";
import { queueHoldWarnings } from "@/lib/whatsapp/hold";

/** Once a day, from the cron path. A lost claim waits for the next minute. */
async function runDailyPaystackBalanceCheck(supabase: SupabaseDbClient, secret: string | undefined) {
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
      p_balance_pesewas: asSqlRpcOptional(balance),
      p_error: asSqlRpcOptional(ok ? null : "unknown"),
      p_attempt: asSqlRpcOptional(typeof attemptId === "string" ? attemptId : null),
    });
  } catch {
    /* The next minute claims again if this one did not finish. */
  }
}

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!bearerMatches(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const paystack = readPaystackSecret();
  const paystackSecret = paystack.state === "set" ? paystack.value : undefined;
  const configMissing = () => NextResponse.json({ error: "config_missing" }, { status: 503 });

  const supabase = createServiceClient();
  if (!supabase) {
    try {
      await queueHoldWarnings();
      await queueDayOfNudges();
      await deliverTicketEmail();
      await deliverWhatsappOutbox();
    } catch (error) {
      if (isConfigMissing(error)) return configMissing();
      throw error;
    }
    if (paystack.state === "missing") return configMissing();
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
    try {
      await supabase.rpc("expire_due_ticket_transfers");
    } catch {
      /* A transfer sweep waits for the next minute. */
    }
    await supabase.rpc("expire_checkout_holds");
    const pending = await supabase.rpc("list_pending_payment_refs");
    const refs = Array.isArray(pending.data) ? pending.data : [];
    for (const row of refs) {
      const reference = typeof row === "string" ? row : row && typeof row === "object" && "reference" in row ? String(row.reference) : "";
      if (!reference || !paystackSecret) continue;
      await verifyAndMark(reference);
    }
    try {
      const unissued = await rpcDynamic(supabase, "list_unissued_paid_refs", {
        p_limit: asSqlRpcOptional(50),
      });
      const missed = Array.isArray(unissued.data) ? unissued.data : [];
      for (const row of missed) {
        const reference =
          typeof row === "string"
            ? row
            : row && typeof row === "object" && "reference" in row
              ? String(row.reference)
              : "";
        if (!reference) continue;
        try {
          await issueTickets(reference);
        } catch (err) {
          const name = err instanceof Error ? err.name : "Error";
          const detail =
            err instanceof Error && /^ticket_[a-z0-9_]+$/.test(err.message) ? err.message : name;
          console.error("ticket issue recovery failed", detail);
        }
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : "Error";
      console.error("unissued ticket sweep failed", name);
    }
    await supabase.rpc("close_expired_date_change_windows");
    if (paystackSecret) await retryFailedRefunds();
    await queueHoldWarnings();
    await queueDayOfNudges();
    await deliverTicketEmail();
    await deliverWhatsappOutbox();
    if (isPayoutReleaseEnabled()) {
      await supabase.rpc("release_due_payouts");
      await supabase.rpc("queue_daily_transfer_email");
      if (paystackSecret) {
        await sendScheduledPayouts();
        await settleStuckTransfers();
      }
    }
    if (paystackSecret) await runDailyPaystackBalanceCheck(supabase, paystackSecret);
    try {
      await deliverRefundDetailsNotices(supabase);
    } catch (error) {
      if (isConfigMissing(error)) throw error;
      /* A sender failure must not fail the minute or hide the heartbeat. */
    }
  } catch (err) {
    if (isConfigMissing(err)) return configMissing();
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

  if (paystack.state === "missing") return configMissing();
  if (sweepError) {
    return NextResponse.json({ ok: false, error: sweepError }, { status: 500 });
  }

  return NextResponse.json({ ok: true, heartbeatId: data.id });
}