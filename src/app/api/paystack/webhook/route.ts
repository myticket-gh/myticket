import { NextResponse } from "next/server";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { markPaidFromVerify } from "@/lib/checkout/server";
import { handlePaystackWebhook } from "@/lib/payments/webhook";
import { refundTestCharge, verifyTransaction } from "@/lib/payments/paystack";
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
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (!secret) return;
      let ok = false;
      try {
        const result = await refundTestCharge({ reference, amountPesewas }, secret);
        ok = result.ok;
      } catch {
        ok = false;
      }
      const supabase = createServiceClient();
      if (!supabase || isLocalPreview()) return;
      await supabase.rpc("note_refund_result", { p_reference: reference, p_amount: amountPesewas ?? null, p_ok: ok });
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

  return NextResponse.json(result.body, { status: result.status });
}
