import { DateChoice } from "@/components/date-change/DateChoice";

export const dynamic = "force-dynamic";

export default async function TicketDateChangePage({
  searchParams,
}: {
  searchParams: Promise<{ tickets?: string }>;
}) {
  const params = await searchParams;
  const ticketIds = (params.tickets ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (ticketIds.length === 0) {
    return (
      <main className="screen">
        <h1>Prove you hold the ticket</h1>
        <p>Open the ticket link from your email, or sign in with the same phone you bought with.</p>
      </main>
    );
  }
  return <DateChoice ticketIds={ticketIds} />;
}
