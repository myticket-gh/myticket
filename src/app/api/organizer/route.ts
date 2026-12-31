import { redirect } from "next/navigation";
import { NextResponse } from "next/server";

import { isConfigMissing } from "@/lib/env/myticket";
import { handleOrganiserForm, PublishValidationError, TransientAuthError } from "@/lib/organizer/actions";

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  try {
    await handleOrganiserForm(form);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isConfigMissing(error)) {
      return NextResponse.json({ error: "config_missing" }, { status: 503 });
    }
    if (error instanceof TransientAuthError) {
      return NextResponse.json(
        { ok: false, error: "auth_temporarily_unavailable", message: error.message },
        { status: 503, headers: { "Retry-After": "2", "Content-Type": "application/json" } },
      );
    }
    if (error instanceof PublishValidationError) {
      const accept = request.headers.get("accept") ?? "";
      if (accept.includes("text/html")) {
        redirect(`/organizer/events/${error.eventId}?notice=${encodeURIComponent(error.code)}`);
      }
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: 422, headers: { "Content-Type": "application/json" } },
      );
    }
    throw error;
  }
}
