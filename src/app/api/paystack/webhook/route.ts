import { NextResponse } from "next/server";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { markPaidFromVerify } from "@/lib/checkout/server";
import { handlePaystackWebhook } from "@/lib/payments/webhook";
import { verifyTransaction } from "@/lib/payments/paystack";
import { chargeRefund, settleRefund } from "@/lib/payments/refund-retry";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  const result = await handlePaystackWebhook({
    rawBody,
    signature,
    secret: process.env.PAYSTACK_SECRET_KEY,
    remember: async (providerEventId) => {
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
    verify: (reference) => verifyTransaction(reference, process.env.PAYSTACK_SECRET_KEY ?? ""),
    markPaid: (reference, amount, currency) => markPaidFromVerify(reference, amount, currency),
    refund: async (reference, amountPesewas) => {
      if (!process.env.PAYSTACK_SECRET_KEY) return;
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
        p_amount: event.amount,
      });
    },
  });

  const transfer = "transfer" in result.body ? result.body.transfer : undefined;
  if (typeof transfer === "string" && !isLocalPreview()) {
    const supabase = createServiceClient();
    const reference = (JSON.parse(rawBody) as { data?: { reference?: string } }).data?.reference;
    if (supabase && reference) {
      const applied = await supabase.rpc("apply_transfer_result", {
        p_reference: reference,
        p_outcome: transfer,
      });
      if (applied.error) {
        return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
      }
    }
  }

  return NextResponse.json(result.body, { status: result.status });
}
