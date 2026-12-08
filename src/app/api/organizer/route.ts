import { NextResponse } from "next/server";

import { isConfigMissing } from "@/lib/env/myticket";
import { handleOrganiserForm } from "@/lib/organizer/actions";

export async function POST(request: Request) {
  const form = await request.formData();
  try {
    await handleOrganiserForm(form);
  } catch (error) {
    if (isConfigMissing(error)) {
      return NextResponse.json({ error: "config_missing" }, { status: 503 });
    }
    throw error;
  }
}
