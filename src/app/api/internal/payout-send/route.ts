import { NextResponse } from "next/server";

import { readPaystackSecret } from "@/lib/env/myticket";
import { sendScheduledPayouts } from "@/lib/payments/send-transfers";
import { bearerMatches } from "@/lib/security/bearer";

/** Admin hook. The same send path as the minute job, so the two cannot both pay. */
export async function POST(request: Request) {
  if (!bearerMatches(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (readPaystackSecret().state === "missing") {
    return NextResponse.json({ error: "config_missing" }, { status: 503 });
  }
  const result = await sendScheduledPayouts();
  return NextResponse.json({ ok: true, sent: result.sent });
}
