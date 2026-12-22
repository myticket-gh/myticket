import { NextResponse } from "next/server";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { readPaystackSecret } from "@/lib/env/myticket";
import { markPaidFromVerify } from "@/lib/checkout/server";
import { handlePaystackWebhook } from "@/lib/payments/webhook";
import { verifyTransaction, verifyTransfer } from "@/lib/payments/paystack";
import { chargeRefund, settleRefund } from "@/lib/payments/refund-retry";
import { asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { createServiceClient } from "@/lib/supabase/server";

function unavailable(status: 500 | 503) {
  return NextResponse.json({ error: "unavailable" }, { status });
}

export async function POST(request: Request) {
  const paystack = readPaystackSecret();
  if (paystack.state === "missing") {
    return NextResponse.json({ error: "config_missing" }, { status: 503 });
  }
  const secret = paystack.state === "set" ? paystack.value : undefined;
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  let inboxId = "";

  const dropInbox = async (): Promise<boolean> => {
    if (!inboxId) return true;
    if (isLocalPreview()) {
      memoryStore().inbox.delete(inboxId);
      return true;
    }
    const supabase = createServiceClient();
    if (!supabase) {
      console.error("inbox_drop_failed");
      return false;
    }
    const { error } = await supabase.from("inbox_events").delete().eq("provider", "paystack").eq("provider_event_id", inboxId);
    if (error) {
      console.error("inbox_drop_failed");
      return false;
    }
    return true;
  };

  let result: Awaited<ReturnType<typeof handlePaystackWebhook>>;
  try {
    result = await handlePaystackWebhook({
      rawBody,
      signature,
      secret,
      remember: async (providerEventId) => {
        inboxId = providerEventId;
        if (isLocalPreview()) {
          const store = memoryStore();
          if (store.inbox.has(providerEventId)) return "replay";
          store.inbox.add(providerEventId);
          return "new";
        }
        const supabase = createServiceClient();
        if (!supabase) throw new Error("unconfigured");
        const { error } = await supabase.from("inbox_events").insert({
          provider: "paystack",
          provider_event_id: providerEventId,
          payload: { reference: "stored-separately" },
          status: "received",
        });
        if (error && error.code === "23505") return "replay";
        if (error) throw new Error(error.message);
        return "new";
      },
      verify: (reference) => verifyTransaction(reference, secret ?? ""),
      verifyTransfer: async (reference) => {
        const supabase = createServiceClient();
        let expected: { amountPesewas: number } | undefined;
        if (supabase && !isLocalPreview()) {
          const { data } = await supabase.rpc("transfer_expected_amount", { p_reference: reference });
          if (typeof data === "number") expected = { amountPesewas: data };
        }
        return verifyTransfer(reference, secret ?? "", fetch, expected);
      },
      markPaid: (reference, amount, currency) => markPaidFromVerify(reference, amount, currency),
      refund: async (reference, amountPesewas) => {
        if (!secret) return;
        if (isLocalPreview()) {
          await chargeRefund({ reference, amountPesewas });
          return;
        }
        await settleRefund({ reference, amountPesewas, reason: "webhook" });
      },
      applyRefund: async (event) => {
        const supabase = createServiceClient();
        if (!supabase || isLocalPreview()) return;
        await supabase.rpc("apply_refund_event", {
          p_reference: event.reference,
          p_provider_refund_id: event.providerRefundId,
          p_provider_status: event.status,
          p_amount: asSqlRpcOptional(event.amount ?? null),
        });
      },
    });
  } catch {
    const dropped = await dropInbox();
    return unavailable(dropped ? 503 : 500);
  }

  const transfer = "transfer" in result.body ? result.body.transfer : undefined;
  if (typeof transfer === "string" && !isLocalPreview()) {
    const supabase = createServiceClient();
    const reference = (JSON.parse(rawBody) as { data?: { reference?: string } }).data?.reference;
    if (transfer === "needs_attention") {
      if (supabase && reference) await supabase.rpc("hold_transfer_mismatch", { p_reference: reference });
      return NextResponse.json(result.body, { status: 200 });
    }
    if (result.status !== 200 || transfer === "unverified") {
      const dropped = await dropInbox();
      if (!dropped) return unavailable(500);
      return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
    }
    if (supabase && reference) {
      const applied = await supabase.rpc("apply_transfer_result", {
        p_reference: reference,
        p_outcome: transfer,
      });
      if (applied.error) {
        const dropped = await dropInbox();
        if (!dropped) return unavailable(500);
        return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
      }
    }
  }

  if (result.status === 503) {
    const dropped = await dropInbox();
    if (!dropped) return unavailable(500);
    return unavailable(503);
  }

  return NextResponse.json(result.body, { status: result.status });
}
