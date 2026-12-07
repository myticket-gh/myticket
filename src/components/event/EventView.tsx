import Image from "next/image";

import { formatCedis } from "@/lib/fees/quote";
import { tierAllIn } from "@/lib/events/load";
import type { PublicEvent } from "@/lib/events/types";

import { whatsappEventLink } from "@/lib/whatsapp/link";

import { CalendarLinks } from "@/components/date-change/CalendarLinks";

import { BuyBar } from "./BuyBar";
import { ReportEventForm } from "./ReportEventForm";

function when(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Accra",
  }).format(new Date(iso));
}

export function EventView({ event }: { event: PublicEvent }) {
  if (event.privateLocked) {
    return (
      <main className="screen">
        <h1>This event is private</h1>
        <p>Open the link the host sent you. It includes a private key.</p>
      </main>
    );
  }

  const ended = event.status === "ended" || event.status === "cancelled";
  const lead = event.tiers[0];
  const leadPrice = !lead ? "" : lead.pricePesewas === 0 ? "Free" : `${formatCedis(tierAllIn(lead))} all in`;

  return (
    <main className="screen">
      {event.isExample ? <p className="badge">Example</p> : null}
      <h1>{event.title}</h1>
      <p className="meta">
        {event.hostName}
        {event.venue ? ` · ${event.venue}` : ""}
      </p>
      <p className="meta">{when(event.startsAt)} Ghana time</p>
      {event.postponed && event.status !== "cancelled" ? (
        <section className="note" role="status">
          <h2>Postponed</h2>
          <p>This event has a new date. If you already hold a ticket, you can keep it or get the ticket price back. People buying now are buying this date.</p>
          <CalendarLinks title={event.title} startsAt={event.startsAt} endsAt={event.endsAt} venue={event.venue} />
        </section>
      ) : null}
      {leadPrice ? <p className="price">{leadPrice}</p> : null}
      {event.whatsappSales ? (
        <p>
          <a href={whatsappEventLink(event.slug)}>Get tickets on WhatsApp</a>
        </p>
      ) : null}
      {event.posterUrl ? (
        <div className="poster">
          <Image className="poster-img" src={event.posterUrl} alt="" fill unoptimized />
        </div>
      ) : (
        <div className="poster poster-fallback" aria-hidden="true">
          {event.title}
        </div>
      )}
      <p>{event.description}</p>
      {event.status === "cancelled" ? (
        <section className="note" role="status">
          <h2>This event was cancelled</h2>
          <p>Your ticket price goes back to the Mobile Money wallet you paid with, within 14 working days. Fees are non-refundable.</p>
        </section>
      ) : ended ? (
        <p className="note" role="status">
          Sales have ended for this event.
        </p>
      ) : null}
      {event.capBlocked ? (
        <section className="note note-warn" aria-labelledby="sales-paused-title">
          <p className="badge">Sales paused</p>
          <h2 id="sales-paused-title">Sales are paused for now</h2>
          <p>This organiser has reached their sales limit, so we can&apos;t take this order. You haven&apos;t been charged.</p>
        </section>
      ) : null}
      <div className="tier-list">
        {event.tiers.map((tier) => (
          <article className={tier.remaining === 0 ? "tier sold-out" : "tier"} key={tier.id}>
            <div>
              <h2 style={{ fontSize: 20, margin: 0 }}>{tier.name}</h2>
              {tier.admitsCount > 1 ? <p className="meta">Admits {tier.admitsCount}</p> : null}
              {tier.remaining === 0 ? <p>Sold out</p> : null}
            </div>
            <p className="price">{tier.pricePesewas === 0 ? "Free" : `${formatCedis(tierAllIn(tier))} all in`}</p>
          </article>
        ))}
      </div>
      <p>
        <a href={`/e/${event.slug}/opengraph-image`}>Share card</a>
      </p>
      <BuyBar event={event} siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
      <ReportEventForm
        eventId={event.id}
        eventTitle={event.title}
        siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
      />
    </main>
  );
}

export function EventSkeleton() {
  return (
    <main className="screen" aria-busy="true" aria-label="Loading event">
      <div className="poster skeleton" />
      <div className="skeleton" style={{ height: 36, marginTop: 16 }} />
      <div className="skeleton" style={{ height: 18, marginTop: 12 }} />
    </main>
  );
}
