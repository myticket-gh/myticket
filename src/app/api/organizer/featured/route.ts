import { NextResponse } from "next/server";

import { asPlacement } from "@/lib/featured/page";
import { startFeaturedPayment } from "@/lib/featured/server";
import { loadOrganiser } from "@/lib/organizer/actions";

export async function POST(request: Request) {
  const form = await request.formData();
  const eventId = String(form.get("eventId") ?? "");
  const placement = asPlacement(String(form.get("placement") ?? ""));
  const city = String(form.get("city") ?? "accra").toLowerCase();
  const category = String(form.get("category") ?? "") || null;
  const startDate = String(form.get("start") ?? "");
  const endDate = String(form.get("end") ?? "");
  const idempotencyKey = String(form.get("idempotencyKey") ?? "");
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === eventId);
  if (!event) {
    return NextResponse.redirect(new URL("/organizer", request.url), 303);
  }
  const origin = new URL(request.url).origin;
  const started = await startFeaturedPayment({
    eventId,
    placement,
    city,
    category: placement === "category_top" ? category : null,
    startDate,
    endDate,
    idempotencyKey,
    callbackUrl: `${origin}/organizer/featured/return`,
  });
  if (!started.ok) {
    return NextResponse.redirect(
      new URL(`/organizer/events/${eventId}/featured/dates?placement=${placement}&notice=${started.error}`, request.url),
      303,
    );
  }
  if (started.authorizationUrl) {
    return NextResponse.redirect(started.authorizationUrl, 303);
  }
  return NextResponse.redirect(new URL(`/organizer/featured/${started.receiptCode}`, request.url), 303);
}
