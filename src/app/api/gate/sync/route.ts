import { NextResponse } from "next/server";

import { readLimitedBody } from "@/lib/scanner/body";
import { syncStaffScans } from "@/lib/scanner/gate-server";
import type { IncomingScan } from "@/lib/scanner/server-scan";

export async function POST(request: Request) {
  const body = await readLimitedBody(request);
  if (!body.ok) return NextResponse.json({ ok: false }, { status: 413 });
  try {
    const parsed = JSON.parse(body.text) as { sessionHash?: unknown; deviceHash?: unknown; scans?: IncomingScan[] };
    const sessionHash = typeof parsed.sessionHash === "string" ? parsed.sessionHash : "";
    const deviceHash = typeof parsed.deviceHash === "string" ? parsed.deviceHash : "";
    const scans = Array.isArray(parsed.scans) ? parsed.scans : [];
    const result = await syncStaffScans({ sessionHash, deviceHash, scans });
    return NextResponse.json(result, { status: result.ok ? 200 : 401 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
