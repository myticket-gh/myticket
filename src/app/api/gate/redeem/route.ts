import { NextResponse } from "next/server";

import { readLimitedBody } from "@/lib/scanner/body";
import { redeemStaffLink } from "@/lib/scanner/gate-server";
import { allowAction } from "@/lib/rate-limit/memory";

const WINDOW_MS = 5 * 60 * 1000;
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
  if (!allowAction(`gate-redeem:${token}`, LIMIT, WINDOW_MS)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  try {
    const result = await redeemStaffLink({ token, code, deviceHash });
    if (!result.ok) return NextResponse.json({ ok: false }, { status: 401 });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
