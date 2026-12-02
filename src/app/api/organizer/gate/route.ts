import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isLocalPreview } from "@/lib/checkout/memory";
import { readLimitedBody } from "@/lib/scanner/body";
import { createStaffLinkDb, revokeStaffLinkDb, unlockStaffLinkDb } from "@/lib/scanner/gate-server";
import { rememberStaffLink, revokeStaffLink, unlockStaffLink } from "@/lib/scanner/memory";
import { bytesToBase64Url } from "@/lib/tickets/codec";

export async function POST(request: Request) {
  const limited = await readLimitedBody(request);
  if (!limited.ok) return NextResponse.json({ ok: false }, { status: 413 });
  const form = new URLSearchParams(limited.text);
  const action = form.get("action") ?? "";
  const eventId = form.get("eventId") ?? "";
  const back = new URL(`/organizer/events/${eventId}/gate`, request.url);
  const demo = eventId === "e-highlife";
  if (demo) {
    if (!isLocalPreview()) return NextResponse.redirect(back, 303);
    if (action === "revoke") revokeStaffLink(eventId, form.get("linkId") ?? "");
    if (action === "unlock") unlockStaffLink(eventId, form.get("linkId") ?? "");
    if (action === "create") {
      const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
      const label = (form.get("label") ?? "Door").slice(0, 80) || "Door";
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

  try {
    if (action === "revoke") await revokeStaffLinkDb(eventId, form.get("linkId") ?? "");
    if (action === "unlock") await unlockStaffLinkDb(eventId, form.get("linkId") ?? "");
    if (action === "create") {
      const created = await createStaffLinkDb(eventId, form.get("label") ?? "Door");
      if (created) {
        const jar = await cookies();
        jar.set("gate_once", JSON.stringify({ token: created.token, code: created.code, label: form.get("label") ?? "Door" }), {
          httpOnly: true,
          sameSite: "lax",
          path: "/organizer",
          maxAge: 120,
        });
      }
    }
  } catch {
    return NextResponse.redirect(back, 303);
  }
  return NextResponse.redirect(back, 303);
}
