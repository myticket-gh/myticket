import { qrPng } from "@/lib/organizer/share-poster";

export async function GET(_request: Request, context: { params: Promise<{ state: string }> }) {
  const { state } = await context.params;
  if (state !== "qp1" && state !== "qp1-dt") {
    return new Response("Not found", { status: 404 });
  }
  const png = await qrPng("https://myticket.gh/s/sunset19");
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": "attachment; filename=\"accra-sunset-sessions-qr.png\"",
    },
  });
}
