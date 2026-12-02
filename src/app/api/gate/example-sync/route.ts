import { NextResponse } from "next/server";

import { isLocalPreview } from "@/lib/checkout/memory";
import { readLimitedBody } from "@/lib/scanner/body";
import { rememberAdmission } from "@/lib/scanner/memory";

export async function POST(request: Request) {
  if (!isLocalPreview()) return NextResponse.json({ ok: false }, { status: 404 });
  const body = await readLimitedBody(request);
  if (!body.ok) return NextResponse.json({ ok: false }, { status: 413 });
  let clientScanId = "";
  try {
    const parsed = JSON.parse(body.text) as { clientScanId?: unknown };
    clientScanId = typeof parsed.clientScanId === "string" ? parsed.clientScanId.slice(0, 80) : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (clientScanId.length < 4) return NextResponse.json({ ok: false }, { status: 400 });
  rememberAdmission("e-highlife", clientScanId);
  return NextResponse.json({ ok: true });
}
