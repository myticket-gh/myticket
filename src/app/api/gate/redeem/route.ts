import { NextResponse } from "next/server";

import { readLimitedBody } from "@/lib/scanner/body";
import { redeemStaffLink } from "@/lib/scanner/gate-server";
import { limitRequest, retryAfterHeader } from "@/lib/rate-limit/check";

const WINDOW_SECONDS = 5 * 60;
const LIMIT = 8;

export async function POST(request: Request) {
  const body = await readLimitedBody(request);
  if (!body.ok) return NextResponse.json({ ok: false }, { status: 413 });
  let token = "";
  let code = "";
  let deviceHash = "";
  try {
    const parsed = JSON.parse(body.text) as { token?: unknown; code?: unknown; deviceHash?: unknown };
    token = typeof parsed.token === "string" ? parsed.token.slice(0, 200) : "";
    code = typeof parsed.code === "string" ? parsed.code.slice(0, 12) : "";
    deviceHash = typeof parsed.deviceHash === "string" ? parsed.deviceHash.slice(0, 128) : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const rate = await limitRequest({
    headers: request.headers,
    action: "gate-redeem",
    limit: LIMIT,
    windowSeconds: WINDOW_SECONDS,
    identifiers: [token ? `staff:${token}` : null, deviceHash ? `device:${deviceHash}` : null],
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false },
      { status: 429, headers: { "Retry-After": retryAfterHeader(rate.retryAfterSeconds) } },
    );
  }
  try {
    const result = await redeemStaffLink({ token, code, deviceHash });
    if (!result.ok) return NextResponse.json({ ok: false }, { status: 401 });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
