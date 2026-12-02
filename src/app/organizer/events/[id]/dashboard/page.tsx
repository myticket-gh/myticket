import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { EventHeldCard, MoneyLoadError } from "@/components/organizer/MoneyPanels";
import { LimitMeter } from "@/components/sales/LimitMeter";
import { loadOrganiser } from "@/lib/organizer/actions";
import { formatHeldRelease, loadEventMoney } from "@/lib/organizer/money";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function EventDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const money = await loadEventMoney(id);
  if (!money.ok) {
    if ("error" in money && money.error) {
      return (
        <OrganiserChrome title={event.title} wide>
          {event.isExample ? <p className="badge">Example</p> : null}
          <MoneyLoadError screen="event" />
          <p>
            <Link href={`/organizer/events/${event.id}`}>Back to manage event</Link>
          </p>
        </OrganiserChrome>
      );
    }
    notFound();
  }

  const capacity = event.tiers.reduce((sum, tier) => sum + tier.quantity, 0);
  const releaseLabel = formatHeldRelease(event.endsAt);
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);

  return (
    <OrganiserChrome title={event.title} wide>
      {event.isExample ? <p className="badge">Example</p> : null}
      <p className="meta">
        {event.status} · {new Date(event.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
      </p>
      {money.reconcileMismatch ? (
        <p className="note note-warn" role="status">
          Our books need a check for this event. Sales still show, but release waits until an admin clears the mismatch.
        </p>
      ) : null}
      <EventHeldCard
        title={event.title}
        endsAt={event.endsAt}
        heldPesewas={money.heldPesewas}
        ticketsSold={money.ticketsSold}
        capacity={capacity}
        releaseLabel={releaseLabel}
      />
      {limit.status === "ok" ? (
        <LimitMeter meter={limit.meter} eventId={event.id} />
      ) : (
        <p className="note note-warn" role="status">
          We couldn&apos;t load the sales limit.
        </p>
      )}
      <div className="money-actions">
        <Link className="btn btn-quiet" href={`/organizer/events/${event.id}/gate`}>
          Gate staff
        </Link>
        <Link className="btn btn-quiet" href={`/organizer/events/${event.id}/sales`}>
          Guest list
        </Link>
      </div>
      <p>
        <Link href={`/organizer/events/${event.id}`}>Back to manage event</Link>
        {" · "}
        <Link href="/organizer/payouts">See all payouts</Link>
      </p>
    </OrganiserChrome>
  );
}