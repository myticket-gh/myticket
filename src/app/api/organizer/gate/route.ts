import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isLocalPreview } from "@/lib/checkout/memory";
import { rememberStaffLink, revokeStaffLink, unlockStaffLink } from "@/lib/scanner/memory";
import { bytesToBase64Url } from "@/lib/tickets/codec";

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 16_384) {
    return NextResponse.json({ ok: false }, { status: 413 });
  }
  const form = await request.formData();
  const action = String(form.get("action") ?? "");
  const eventId = String(form.get("eventId") ?? "");
  const back = new URL(`/organizer/events/${eventId}/gate`, request.url);
  if (!isLocalPreview()) {
    return NextResponse.redirect(back, 303);
  }
  if (action === "revoke") revokeStaffLink(eventId, String(form.get("linkId") ?? ""));
  if (action === "unlock") unlockStaffLink(eventId, String(form.get("linkId") ?? ""));
  if (action === "create") {
    const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const label = String(form.get("label") ?? "Door").slice(0, 80) || "Door";
    rememberStaffLink({
      id: crypto.randomUUID(),
      eventId,
      label,
      token,
      code,
      revoked: false,
      unlockGeneration: 0,
      lockedUntil: null,
    });
    const jar = await cookies();
    jar.set("gate_once", JSON.stringify({ token, code, label }), {
      httpOnly: true,
      sameSite: "lax",
      path: "/organizer",
      maxAge: 120,
    });
  }
  return NextResponse.redirect(back, 303);
}
