import { posterPdf } from "@/lib/organizer/share-poster";

export async function GET(_request: Request, context: { params: Promise<{ state: string }> }) {
  const { state } = await context.params;
  if (state !== "qp1" && state !== "qp1-dt") {
    return new Response("Not found", { status: 404 });
  }
  const pdf = posterPdf({
    title: "Accra Sunset Sessions",
    when: "Sat 19 Dec, 4 PM · Skybar 25",
    url: "https://myticket.gh/s/sunset19",
  });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=\"accra-sunset-sessions-poster.pdf\"",
    },
  });
}
