import { NextResponse } from "next/server";

import { loadOrganiser } from "@/lib/organizer/actions";
import { qrPosterSvg } from "@/lib/organizer/qr-poster";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) return new NextResponse("Not found", { status: 404 });
  const origin = new URL(request.url).origin;
  const path = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  const svg = await qrPosterSvg(`${origin}${path}`);
  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "content-disposition": `attachment; filename="${event.slug}-qr.svg"`,
      "cache-control": "no-store",
    },
  });
}
