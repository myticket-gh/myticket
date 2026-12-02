import Link from "next/link";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function HowLimitsWorkPage() {
  const data = await loadOrganiser();
  const event = data.events[0];
  return (
    <OrganiserChrome title="How limits work">
      <p>Limits protect buyers while we get to know new organisers.</p>
      <section className="limit-card" aria-label="Limit amounts">
        <p>New organisers: GH¢ 3,000 total across all events.</p>
        <p>After the first clean event: GH¢ 10,000 per event.</p>
      </section>
      <h2>What is a clean event?</h2>
      <ul>
        <li>It has ended and was not cancelled.</li>
        <li>72 hours after it ends, there is no open refund. Disputes are checked once that queue exists.</li>
        <li>It sold at least GH¢ 500 in paid tickets, and 20 or more tickets were admitted by QR. Free events do not count.</li>
      </ul>
      <h2>At the limit</h2>
      <ul>
        <li>Sales pause. Buyers see “Sales paused”. They are not shown the amounts.</li>
        <li>Tickets already sold keep working.</li>
        <li>Need more? Ask for a higher limit. We reply by email within 1 working day.</li>
      </ul>
      <div className="action-row">
        {event ? (
          <Link className="btn btn-primary" href={`/organizer/events/${event.id}/limit`}>
            Request a higher limit
          </Link>
        ) : null}
        <Link className="btn btn-quiet" href="/organizer">
          Back to events
        </Link>
      </div>
    </OrganiserChrome>
  );
}
