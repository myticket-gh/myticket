import { NextResponse } from "next/server";

import { createServiceClient } from "@/lib/supabase/server";

type Decision = { ok: boolean; reason: string; status: number };

type ApprovalDeps = {
  decide?: (input: { reference: string; amount: number; recipient: string; organizerId: string }) => Promise<Decision>;
  alert?: (reference: string) => Promise<void>;
};

function readBody(value: unknown): { reference: string; amount: number; recipient: string; organizerId: string } | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const reference = typeof body.reference === "string" ? body.reference : "";
  const recipient = typeof body.recipient === "string" ? body.recipient : "";
  const organizerId = typeof body.organizer_id === "string" ? body.organizer_id : "";
  const amount = typeof body.amount === "number" ? body.amount : Number.NaN;
  if (!reference || !recipient || !organizerId || !Number.isInteger(amount)) return null;
  return { reference, amount, recipient, organizerId };
}

/** Paystack calls this before a Transfer. Anything other than an exact scheduled match is not paid. */
export async function decideTransferApproval(request: Request, deps?: ApprovalDeps) {
  let input: ReturnType<typeof readBody>;
  try {
    input = readBody(await request.json());
  } catch {
    return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
  }
  if (!input) return NextResponse.json({ ok: false, reason: "rejected" }, { status: 400 });

  try {
    const decision = deps?.decide ? await deps.decide(input) : await decideInDatabase(input);
    if (!decision) return NextResponse.json({ ok: false, reason: "blocked" }, { status: 503 });
    if (decision.status !== 200) {
      if (deps?.alert) await deps.alert(input.reference);
      return NextResponse.json({ ok: false, reason: "rejected" }, { status: 400 });
    }
    return NextResponse.json({ ok: true, reason: "approved" }, { status: 200 });
  } catch {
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
