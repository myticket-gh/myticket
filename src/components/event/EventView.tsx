import { GoodToKnowRow, HostRow, LineupRow } from "@/components/ui/DetailRows";
import { RelatedRow } from "@/components/ui/RelatedRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { whatsappEventLink } from "@/lib/whatsapp/link";
import type { EventPreview } from "@/lib/events/preview";
import { blockReason, relatedFirst } from "@/lib/events/page-state";
import { relatedRows } from "@/lib/events/related";
import type { PublicEvent } from "@/lib/events/types";
import { ghanaWhen } from "@/lib/events/when";

import { BuyBar } from "./BuyBar";
import { CalendarActions } from "./CalendarActions";
import { EventShell } from "./EventShell";
import { ReportEventForm } from "./ReportEventForm";
import { ShareActions } from "./ShareActions";

import "@/styles/home.css";
import "@/styles/event-page.css";

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

function RelatedBlocks({ event }: { event: PublicEvent }) {
  const rows = relatedRows(event);
  const host =
    rows.hostTitle && rows.host.length > 0 ? (
      <RelatedRow title={rows.hostTitle} events={rows.host} max={4} note="Prices include all fees" />
    ) : null;
  const like =
    rows.likeTitle && rows.like.length > 0 ? (
      <div className="ev-like">
        <RelatedRow title={rows.likeTitle} events={rows.like} max={6} note="Prices include all fees" />
      </div>
    ) : null;
  return { host, like };
}

export function EventView({ event, preview }: { event: PublicEvent; preview?: EventPreview }) {
  if (event.privateLocked) {
    return (
      <EventShell>
        <main className="screen ev-page">
          <div className="ev-stack">
            <h1>This event is private</h1>
            <p className="ev-copy">Open the link the host sent you. It includes a private key.</p>
          </div>
        </main>
      </EventShell>
    );
  }

  const reason = blockReason(event, {
    waitlist: preview?.waitlist,
    salesHeld: preview?.salesHeld,
    salesEnded: preview?.salesEnded,
  });
  const when = ghanaWhen(event.startsAt);
  const showRelatedFirst = relatedFirst(reason);
  const related = RelatedBlocks({ event });
  const about = event.description ? (
    <section className="ev-stack" aria-labelledby="ev-about">
      <h2 id="ev-about" className="ev-label">
        About
      </h2>
      <p className="ev-copy">{event.description}</p>
    </section>
  ) : null;
  const lineup =
    preview?.lineup && preview.lineup.length > 0 ? (
      <section className="ev-stack" aria-labelledby="ev-lineup">
        <h2 id="ev-lineup" className="ev-label">
          Lineup
        </h2>
        {preview.lineup.map((person) => (
          <LineupRow key={`${person.name}-${person.time}`} name={person.name} role={person.role} time={person.time} />
        ))}
      </section>
    ) : null;
  const notes =
    preview?.notes && preview.notes.length > 0 ? (
      <section className="ev-stack" aria-labelledby="ev-know">
        <h2 id="ev-know" className="ev-label">
          Good to know
        </h2>
        {preview.notes.map((item) => (
          <GoodToKnowRow key={item.label} label={item.label} value={item.value} />
        ))}
      </section>
    ) : null;

  return (
    <EventShell>
      <main className="screen ev-page">
        <div className="ev-grid">
          <div className="ev-intro ev-stack">
            <div className="poster ev-poster">
              {event.posterUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- same poster treatment as the homepage
                <img src={event.posterUrl} alt="" width={800} height={1000} />
              ) : (
                <span className="ev-poster-empty">No poster</span>
              )}
            </div>
            <h1>{event.title}</h1>
            {event.hostName ? <HostRow name={event.hostName} detail="Host" /> : null}
            {when ? (
              <div className="ev-fact">
                <span className="ev-fact-icon">
                  <CalendarIcon />
                </span>
                <span>
                  <span className="ev-fact-main">{when.day}</span>
                  <span className="ev-fact-sub">{when.time}</span>
                </span>
              </div>
            ) : null}
            {event.venue ? (
              <div className="ev-fact">
                <span className="ev-fact-icon">
                  <PinIcon />
                </span>
                <span>
                  <span className="ev-fact-main">{event.venue}</span>
                  <span className="ev-fact-sub">Venue</span>
                </span>
              </div>
            ) : null}
            {event.postponed && event.status !== "cancelled" ? (
              <section className="ev-stack" role="status">
                <h2 className="ev-label">Postponed</h2>
                <p className="ev-copy">
                  This event has a new date. If you already hold a ticket, you can keep it or get the ticket price back.
                  People buying now are buying this date.
                </p>
              </section>
            ) : null}
            {event.status === "cancelled" ? (
              <section className="ev-stack" role="status">
                <h2 className="ev-label">This event was cancelled</h2>
                <p className="ev-copy">
                  Your ticket price goes back to the Mobile Money wallet you paid with, within 14 working days. Fees are
                  non-refundable.
                </p>
              </section>
            ) : null}
            {reason === "ended" ? (
              <p className="ev-copy" role="status">
                This event has ended.
              </p>
            ) : null}
            {reason === "sales_ended" ? (
              <p className="ev-copy" role="status">
                Sales have ended for this event.
              </p>
            ) : null}
          </div>
          <BuyBar
            event={event}
            preview={preview}
            siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          />
          <div className="ev-rest ev-stack">
            {showRelatedFirst ? related.host : null}
            {showRelatedFirst ? related.like : null}
            {about}
            {lineup}
            {notes}
            {event.venue ? (
              <section className="ev-stack" aria-labelledby="ev-location">
                <h2 id="ev-location" className="ev-label">
                  Location
                </h2>
                <p className="ev-copy">{event.venue}</p>
              </section>
            ) : null}
            {event.whatsappSales ? (
              <p className="ev-copy">
                <a className="sc-btn sc-btn-secondary" href={whatsappEventLink(event.slug)}>
                  Get tickets on WhatsApp
                </a>
              </p>
            ) : null}
            <ShareActions title={event.title} slug={event.slug} />
            <CalendarActions title={event.title} startsAt={event.startsAt} endsAt={event.endsAt} venue={event.venue} />
            {showRelatedFirst ? null : related.host}
            <ReportEventForm
              eventId={event.id}
              eventTitle={event.title}
              siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
              startOpen={preview?.report === "open"}
              initialState={preview?.report === "sent" || preview?.report === "blocked" ? "sent" : "form"}
              allowBlock={preview?.report === "sent" || preview?.report === "blocked"}
              initialBlocked={preview?.report === "blocked"}
            />
          </div>
        </div>
        {showRelatedFirst ? null : related.like}
      </main>
    </EventShell>
  );
}

export function EventSkeleton() {
  return (
    <EventShell>
      <main className="screen ev-page" aria-busy="true" aria-label="Loading event">
        <div className="ev-stack">
          <div className="poster" />
          <Skeleton label="Loading event" />
        </div>
      </main>
    </EventShell>
  );
}
