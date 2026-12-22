import { notFound } from "next/navigation";

import { LimitSentScreen } from "@/components/organizer/money/MoneyScreens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function LimitRequestSentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  const meter = limit.status === "ok" ? limit.meter : null;
  const paused = meter != null && meter.usedPesewas >= meter.capPesewas;
  return (
    <LimitSentScreen
      organiserName={"name" in data && data.name ? data.name : "Organiser"}
      title={event.title}
      waitlist={null}
      paused={paused}
      backHref={`/organizer/events/${event.id}/limit`}
      dashHref={`/organizer/events/${event.id}/dashboard`}
    />
  );
}
