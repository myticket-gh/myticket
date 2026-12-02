import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { formatCedis } from "@/lib/fees/quote";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function SalesPausedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  const meter = limit.status === "ok" ? limit.meter : null;
  return (
    <OrganiserChrome title={event.title}>
      <section className="limit-card" aria-labelledby="paused-title">
        <h2 id="paused-title">Sales paused</h2>
        {meter ? (
          <p>
            You have reached {formatCedis(meter.capPesewas)}
            {meter.graduated ? " on this event." : " across your events."} Buyers see “Sales paused”.
            {meter.over ? ` The books show ${formatCedis(meter.usedPesewas)} because a late payment crossed the limit.` : ""}
          </p>
        ) : (
          <p>Buyers see “Sales paused”. We couldn’t load the exact amounts.</p>
        )}
        {meter ? (
          <div className="limit-meter" aria-hidden="true">
            <span style={{ width: "100%" }} />
          </div>
        ) : null}
      </section>
      <h2>What happens next</h2>
      <ul>
        <li>The limit becomes GH¢ 10,000 per event once one event ends cleanly: GH¢ 500 or more in paid sales, 20 QR check-ins, not cancelled, and no open refund 72 hours after it ends. Free events do not count.</li>
        <li>While you are new, every paid event pauses together. After that first clean event, only the event at its own limit pauses.</li>
        <li>Need more for this event? Ask for a higher limit. We reply by email within 1 working day.</li>
      </ul>
      <div className="action-row">
        <Link className="btn btn-quiet" href="/organizer/limits">
          How limits work
        </Link>
        <Link className="btn btn-primary" href={`/organizer/events/${event.id}/limit`}>
          Request a higher limit
        </Link>
      </div>
    </OrganiserChrome>
  );
}
