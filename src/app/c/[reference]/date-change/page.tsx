import { DateChoice } from "@/components/date-change/DateChoice";
import { DateChangeProvePage } from "@/components/date-change/DateChangeProvePage";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type BuyerTickets = {
  ok?: boolean;
  ticket_ids?: string[];
  title?: string;
  starts_at?: string;
  ends_at?: string;
  venue?: string;
};

export default async function TicketDateChangePage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ tickets?: string }>;
}) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const fromQuery = (query.tickets ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (fromQuery.length > 0) {
    return <DateChoice look="frame" ticketIds={fromQuery} receiptHref={`/c/${reference}`} ticketHref={`/c/${reference}/ticket`} />;
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("buyer_date_change_tickets", { p_reference: reference });
    const result = data && typeof data === "object" ? (data as BuyerTickets) : null;
    const ticketIds = Array.isArray(result?.ticket_ids) ? result.ticket_ids.filter((id) => typeof id === "string") : [];
    if (result?.ok && ticketIds.length > 0) {
      return (
        <DateChoice
          look="frame"
          ticketIds={ticketIds}
          title={typeof result.title === "string" ? result.title : undefined}
          startsAt={typeof result.starts_at === "string" ? result.starts_at : undefined}
          endsAt={typeof result.ends_at === "string" ? result.ends_at : undefined}
          venue={typeof result.venue === "string" ? result.venue : undefined}
          receiptHref={`/c/${reference}`}
          ticketHref={`/c/${reference}/ticket`}
        />
      );
    }
  } catch {
    // A guest with only the pass link is not given a choice here.
  }

  return <DateChangeProvePage />;
}
