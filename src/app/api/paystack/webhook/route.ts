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
      await refundTestCharge({ reference, amountPesewas }, secret);
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
