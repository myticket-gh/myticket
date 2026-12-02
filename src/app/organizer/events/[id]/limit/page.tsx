import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { formatCedis } from "@/lib/fees/quote";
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
  const meter = limit.status === "ok" ? limit.meter : null;
  const cap = meter?.capPesewas ?? 0;
  const offer5 = cap < 500_000;
  const offer10 = cap < 1_000_000;
  return (
    <OrganiserChrome title="Request a higher limit">
      <p className="meta">{event.title}</p>
      {meter ? (
        <p>
          Current limit {formatCedis(meter.capPesewas)} · used {formatCedis(meter.usedPesewas)}
          {meter.graduated ? " on this event" : " across your events"}.
        </p>
      ) : null}
      {query.error === "amount" ? <p className="note note-warn" role="status">Enter an amount above zero.</p> : null}
      {query.error === "pending" ? <p className="note note-warn" role="status">You already have a request waiting. We reply by email.</p> : null}
      {query.error === "not_a_raise" ? <p className="note note-warn" role="status">That amount is not above the current limit.</p> : null}
      {query.error === "failed" ? <p className="note note-warn" role="status">We couldn’t send that request. Try again.</p> : null}
      <form className="limit-form" action="/api/organizer/limit-request" method="post">
        <input type="hidden" name="event_id" value={event.id} />
        <fieldset className="limit-choices">
          <legend>Limit you need for this event</legend>
          {offer5 ? (
            <label>
              <input type="radio" name="asked_pesewas" value="500000" defaultChecked={!offer10} /> GH¢ 5,000
            </label>
          ) : null}
          {offer10 ? (
            <label>
              <input type="radio" name="asked_pesewas" value="1000000" defaultChecked /> GH¢ 10,000
            </label>
          ) : null}
          <label>
            <input type="radio" name="asked_pesewas" value="other" defaultChecked={!offer5 && !offer10} /> Other
          </label>
        </fieldset>
        <label>
          Other amount, in cedis
          <input name="asked_cedis" inputMode="decimal" autoComplete="off" />
        </label>
        <p>Raises above GH¢ 10,000 need the owner. We do not approve them automatically.</p>
        <label>
          Tell us about the event
          <textarea name="note" maxLength={500} rows={4} />
        </label>
        <button className="btn btn-primary" type="submit">
          Send request
        </button>
      </form>
      <p>
        <Link href={`/organizer/events/${event.id}/paused`}>Back</Link>
      </p>
    </OrganiserChrome>
  );
}
