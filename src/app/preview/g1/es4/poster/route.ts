import { NextResponse } from "next/server";

import { SAMPLE_EVENT } from "@/lib/organizer/frame-model";
import { qrPosterSvg } from "@/lib/organizer/qr-poster";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const svg = await qrPosterSvg(`${origin}${SAMPLE_EVENT.path}`);
  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "content-disposition": "attachment; filename=accra-sunset-sessions-qr.svg",
      "cache-control": "no-store",
    },
  });
}
