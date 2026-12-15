import { ensureShareCode, openManaged } from "@/lib/organizer/manage-data";
import { qrPng } from "@/lib/organizer/share-poster";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const managed = await openManaged(id);
  const code = await ensureShareCode(managed.event.id, managed.shareCode);
  const png = await qrPng(`https://myticket.gh/s/${code}`);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${managed.event.slug}-qr.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
