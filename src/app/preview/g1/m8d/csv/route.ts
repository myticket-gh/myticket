import { NextResponse } from "next/server";

import { guestCsv, SAMPLE_GUESTS } from "@/lib/organizer/frame-model";

export function GET() {
  return new NextResponse(guestCsv(SAMPLE_GUESTS), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=guests.csv",
      "cache-control": "no-store",
    },
  });
}
