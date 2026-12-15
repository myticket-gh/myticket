import { NextResponse } from "next/server";

import { guestCsv } from "@/lib/organizer/frame-model";
import { loadGuestBoard } from "@/lib/organizer/live-frames";
import { loadOrganiser } from "@/lib/organizer/actions";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) return new NextResponse("Not found", { status: 404 });
  const board = await loadGuestBoard(id, "");
  if (board.gap) return new NextResponse(board.gap, { status: 503 });
  const body = guestCsv(board.guests);
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${event.slug}-guests.csv"`,
      "cache-control": "no-store",
    },
  });
}
