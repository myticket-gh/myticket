import { notFound } from "next/navigation";

import { SalesPausedScreen } from "@/components/organizer/money/MoneyScreens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function SalesPausedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  return (
    <SalesPausedScreen
      organiserName={"name" in data && data.name ? data.name : "Organiser"}
      title={event.title}
      meter={limit.status === "ok" ? limit.meter : null}
      waitlist={null}
      backHref={`/organizer/events/${event.id}/dashboard`}
      limitHref={`/organizer/events/${event.id}/limit`}
      supportHref="/contact"
    />
  );
}
