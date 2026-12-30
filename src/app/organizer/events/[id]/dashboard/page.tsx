import { notFound } from "next/navigation";

import { EventDashboardScreen } from "@/components/organizer/money/MoneyScreens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadEventMoney, loadPayoutSummary } from "@/lib/organizer/money";
import { loadSalesLimit } from "@/lib/sales/limits";

function daysUntil(startsAt: string): number {
  const start = new Date(startsAt).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.ceil((start - Date.now()) / 86_400_000));
}

function whenLine(startsAt: string): string {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return "";
  const day = start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const days = daysUntil(startsAt);
  return days > 0 ? `${day} · ${days} days to go` : day;
}

function releaseBadge(endsAt: string): string {
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return "Held";
  const release = new Date(end.getTime() + 72 * 60 * 60 * 1000);
  return `Paid ${release.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
}

export default async function EventDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const money = await loadEventMoney(id);
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  const payouts = await loadPayoutSummary(organizerId);
  const capacity =
    money.ok && money.totalCapacity > 0
      ? money.totalCapacity
      : event.tiers.reduce((sum, tier) => sum + tier.quantity, 0);

  if (!money.ok) {
    if ("error" in money && money.error) {
      return (
        <EventDashboardScreen
          organiserName={organiserName}
          title={event.title}
          when={whenLine(event.startsAt)}
          salesPesewas={0}
          sold={0}
          capacity={capacity}
          today={0}
          todayPesewas={0}
          daysToGo={daysUntil(event.startsAt)}
          heldPesewas={0}
          paidOutPesewas={0}
          recipientLine={payouts.status === "ok" ? (payouts.summary.recipient?.label ?? "payout account") : "payout account"}
          releaseBadge={releaseBadge(event.endsAt)}
          meter={limit.status === "ok" ? limit.meter : null}
          shareHref={`/organizer/events/${event.id}/share`}
          gateHref={`/organizer/events/${event.id}/gate`}
          guestsHref={`/organizer/events/${event.id}/guests`}
          ordersHref={`/organizer/events/${event.id}/guests`}
          backHref={`/organizer/events/${event.id}`}
          viewHref={`/e/${event.slug}`}
          preview={false}
      draft={event.status === "draft"}
          error
        />
      );
    }
    notFound();
  }

  return (
    <EventDashboardScreen
      organiserName={organiserName}
      title={event.title}
      when={whenLine(event.startsAt)}
      salesPesewas={money.faceSoldPesewas}
      sold={money.ticketsSold}
      capacity={capacity}
      today={0}
      todayPesewas={0}
      daysToGo={daysUntil(event.startsAt)}
      heldPesewas={money.heldPesewas}
      paidOutPesewas={payouts.status === "ok" ? payouts.summary.paidOutPesewas : 0}
      recipientLine={payouts.status === "ok" ? (payouts.summary.recipient?.label ?? "payout account") : "payout account"}
      releaseBadge={releaseBadge(event.endsAt)}
      meter={limit.status === "ok" ? limit.meter : null}
      shareHref={`/organizer/events/${event.id}/share`}
      gateHref={`/organizer/events/${event.id}/gate`}
      guestsHref={`/organizer/events/${event.id}/guests`}
      ordersHref={`/organizer/events/${event.id}/guests`}
      backHref={`/organizer/events/${event.id}`}
      viewHref={`/e/${event.slug}`}
      preview={false}
      draft={event.status === "draft"}
      paused={limit.status === "ok" && limit.meter.usedPesewas >= limit.meter.capPesewas}
      reconcileMismatch={money.reconcileMismatch}
    />
  );
}
