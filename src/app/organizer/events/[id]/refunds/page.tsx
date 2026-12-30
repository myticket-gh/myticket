import { notFound } from "next/navigation";

import { RefundsCancelledScreen, RefundsProgressScreen } from "@/components/organizer/money/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadEventRefunds } from "@/lib/organizer/refunds";

export default async function RefundProgressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const backHref = `/organizer/events/${event.id}`;
  const viewHref = event.slug ? `/e/${event.slug}` : "/organizer";
  const refunds = await loadEventRefunds(event.id);
  const live = {
    refunded: refunds.refunded,
    inProgress: refunds.inProgress,
    needsBuyer: refunds.needsBuyer,
    refundedPesewas: refunds.refundedPesewas,
    totalPesewas: refunds.totalPesewas,
    rows: refunds.rows,
    failed: refunds.failed,
  };
  if (event.status === "cancelled") {
    return (
      <RefundsCancelledScreen
        organiserName={organiserName}
        backHref={backHref}
        viewHref={viewHref}
        eventLine={`${event.title} · cancelled`}
        live={live}
      />
    );
  }
  return (
    <RefundsProgressScreen
      organiserName={organiserName}
      backHref={backHref}
      viewHref={viewHref}
      eventLine={`${event.title} · refunds after reports`}
      live={live}
    />
  );
}
