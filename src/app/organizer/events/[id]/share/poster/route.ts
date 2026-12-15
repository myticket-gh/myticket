import { openManaged, ensureShareCode } from "@/lib/organizer/manage-data";
import { posterPdf } from "@/lib/organizer/share-poster";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const managed = await openManaged(id);
  const code = await ensureShareCode(managed.event.id, managed.shareCode);
  const when = new Date(managed.event.startsAt).toLocaleString("en-GB", { timeZone: "Africa/Accra" });
  const pdf = posterPdf({ title: managed.event.title, when, url: `https://myticket.gh/s/${code}` });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${managed.event.slug}-poster.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
