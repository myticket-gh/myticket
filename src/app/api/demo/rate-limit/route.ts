import { NextResponse } from "next/server";

import { buildRateLimitResponse } from "@/lib/rate-limit/helpers";
import { checkRateLimit } from "@/lib/rate-limit/check";
import { createServiceClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const supabase = createServiceClient();
  if (!supabase) {
    const body = buildRateLimitResponse(60);
    return NextResponse.json(body, { status: 429, headers: { "Retry-After": "60" } });
  }

  const result = await checkRateLimit(supabase, {
    key: ip,
    action: "demo",
    limit: 5,
    windowSeconds: 60,
  });

  if (!result.ok) {
    return NextResponse.json(result.body, {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    });
  }

  return NextResponse.json({ ok: true, remaining: result.remaining });
}