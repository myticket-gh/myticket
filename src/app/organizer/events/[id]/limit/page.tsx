import { notFound } from "next/navigation";

import { LimitRequestScreen } from "@/components/organizer/money/MoneyScreens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function LimitRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  return (
    <LimitRequestScreen
      organiserName={"name" in data && data.name ? data.name : "Organiser"}
      eventId={event.id}
      meter={limit.status === "ok" ? limit.meter : null}
      note=""
      preview={false}
      verified={Boolean("payoutReady" in data && data.payoutReady)}
      error={query.error}
      backHref={`/organizer/events/${event.id}/paused`}
    />
  );
}
