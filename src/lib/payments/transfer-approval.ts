import { NextResponse } from "next/server";

import { createServiceClient } from "@/lib/supabase/server";

type Decision = { ok: boolean; reason: string; status: number };

type ApprovalDeps = {
  decide?: (input: { reference: string; amount: number; recipient: string; organizerId: string }) => Promise<Decision>;
  alert?: (reference: string) => Promise<void>;
};

function readBody(value: unknown): { reference: string; amount: number; recipient: string; organizerId: string } | null {
  if (!value || typeof value !== "object") return null;
  const root = value as Record<string, unknown>;
  const source =
    root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : root;
  const reference = typeof source.reference === "string" ? source.reference : "";
  const recipientValue = source.recipient;
  const recipient =
    typeof recipientValue === "string"
      ? recipientValue
      : recipientValue && typeof recipientValue === "object" && typeof (recipientValue as { recipient_code?: unknown }).recipient_code === "string"
        ? (recipientValue as { recipient_code: string }).recipient_code
        : "";
  const organizerId = typeof root.organizer_id === "string" ? root.organizer_id : "";
  const amount = typeof source.amount === "number" ? source.amount : Number.NaN;
  if (!reference || !recipient || !Number.isInteger(amount)) return null;
  return { reference, amount, recipient, organizerId };
}

async function queueAlert(reason: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("queue_transfer_approval_alert", { p_reason: reason });
}

/** Paystack calls this before a Transfer. Anything other than an exact scheduled match is not paid. */
export async function decideTransferApproval(request: Request, deps?: ApprovalDeps) {
  let input: ReturnType<typeof readBody>;
  try {
    input = readBody(await request.json());
  } catch {
    await queueAlert("unparseable");
    return NextResponse.json({ ok: false, reason: "rejected" }, { status: 400 });
  }
  if (!input) {
    await queueAlert("rejected");
    return NextResponse.json({ ok: false, reason: "rejected" }, { status: 400 });
  }

  try {
    const decision = deps?.decide ? await deps.decide(input) : await decideInDatabase(input);
    if (!decision) return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
    if (decision.status !== 200) {
      // The database already queued the owner email for a real mismatch.
      if (deps?.alert) await deps.alert(input.reference);
      return NextResponse.json({ ok: false, reason: "rejected" }, { status: decision.status === 503 ? 503 : 400 });
    }
    return NextResponse.json({ ok: true, reason: "approved" }, { status: 200 });
  } catch {
    await queueAlert("blocked");
    return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
  }
}

async function decideInDatabase(input: {
  reference: string;
  amount: number;
  recipient: string;
  organizerId: string;
}): Promise<Decision | null> {
  const supabase = createServiceClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("decide_transfer_approval", {
    p_reference: input.reference,
    p_amount: input.amount,
    p_recipient: input.recipient,
    p_organizer_id: input.organizerId,
  });
  if (error || !data) return null;
  const row = data as Decision;
  return { ok: Boolean(row.ok), reason: row.reason, status: row.status };
}
