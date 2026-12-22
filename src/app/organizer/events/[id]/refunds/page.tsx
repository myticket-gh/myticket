import { notFound } from "next/navigation";

import { RefundsCancelledScreen, RefundsProgressScreen } from "@/components/organizer/money/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function RefundProgressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const backHref = `/organizer/events/${event.id}`;
  const viewHref = event.slug ? `/e/${event.slug}` : "/organizer";
  if (event.status === "cancelled") {
    return (
      <RefundsCancelledScreen
        organiserName={organiserName}
        backHref={backHref}
        viewHref={viewHref}
        eventLine={`${event.title} · cancelled`}
      />
    );
  }
  return (
    <RefundsProgressScreen
      organiserName={organiserName}
      backHref={backHref}
      viewHref={viewHref}
      eventLine={`${event.title} · refunds after reports`}
    />
  );
}
