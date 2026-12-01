import { NextResponse } from "next/server";

import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createServiceClient();
  if (!supabase) {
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

  await supabase.rpc("sweep_expired_outbox_leases");

  return NextResponse.json({ ok: true, heartbeatId: data.id });
}