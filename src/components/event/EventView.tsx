import Link from "next/link";

import { RelatedRow } from "@/components/ui/RelatedRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { checkoutMessage } from "@/lib/checkout/copy";
import { whatsappEventLink } from "@/lib/whatsapp/link";
import type { EventPreview } from "@/lib/events/preview";
import { blockReason, type BlockReason } from "@/lib/events/page-state";
import { relatedRows } from "@/lib/events/related";
import { eventSchedule, venueCity } from "@/lib/events/schedule";
import type { PublicEvent } from "@/lib/events/types";

import { BuyBar } from "./BuyBar";
import { EventActions, PosterMore } from "./EventActions";
import { EventShell } from "./EventShell";
import { BackIcon, CalIcon, ChatIcon, ChevronIcon, InfoIcon, PinIcon } from "./icons";
import { ReportEventForm } from "./ReportEventForm";

import "@/styles/home.css";
import "@/styles/event-page.css";

const LIKE_POLICY =
  "Picked by city, date and type of event. Never based on what you browse. One Featured spot at most, always labelled.";

function hostInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase("en-GB") : "?";
}

function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => Array.from(part)[0] ?? "");
  const text = letters.join("");
  return text ? text.toLocaleUpperCase("en-GB") : "?";
}

function statusBadge(reason: BlockReason): string | null {
  switch (reason) {
    case "paused":
    case "sales_held":
      return "Sales paused";
    case "sold_out":
      return "Sold out";
    case "ended":
      return "Ended";
    case "sales_ended":
      return "Sales ended";
    case "cancelled":
      return "Cancelled";
    case "waitlist_offer":
    case "waitlist_joined":
      return "Waitlist";
    case "display_only":
    case "open":
    case "private":
      return null;
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}

function HostCard({ name, chevron = false }: { name: string; chevron?: boolean }) {
  return (
    <div className="ev-host">
      <span className="ev-avatar" aria-hidden="true">
        {hostInitial(name)}
      </span>
      <span className="ev-host-name">{name}</span>
      {chevron ? (
        <span className="ev-host-chevron" aria-hidden="true">
          <ChevronIcon />
        </span>
      ) : null}
    </div>
  );
}

export function EventView({ event, preview }: { event: PublicEvent; preview?: EventPreview }) {
  if (event.privateLocked) {
    return (
      <EventShell>
        <main className="screen ev-page">
          <div className="ev-main">
            <h1>This event is private</h1>
            <p className="ev-prose">Open the link the host sent you. It includes a private key.</p>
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
  const badge = statusBadge(reason);
  const schedule = eventSchedule(event.startsAt, event.endsAt);
  const city = event.venue ? venueCity(event.venue) : null;
  const mapsQuery = event.venue ? [event.venue, /ghana/i.test(event.venue) ? "" : "Ghana"].filter(Boolean).join(", ") : "";
  const maps = mapsQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}` : "";
  // Direct embed URL (the ?output=embed form redirects through a SAMEORIGIN response, which blocks framing).
  const mapEmbed = mapsQuery
    ? `https://www.google.com/maps/embed?origin=mfe&pb=!1m2!2m1!1s${encodeURIComponent(mapsQuery)}`
    : "";
  const rows = relatedRows(event);
  const hostEvents = rows.hostTitle && rows.host.length > 0 ? rows.host : null;
  const hostRow = (place: "phone" | "desk") =>
    hostEvents ? (
      <div className={place === "desk" ? "ev-from ev-from-desk" : "ev-from ev-from-phone"}>
        <RelatedRow title={rows.hostTitle} events={hostEvents} max={4} note="" />
      </div>
    ) : null;
  const likeRow =
    rows.likeTitle && rows.like.length > 0 ? (
      <div className="ev-like">
        <RelatedRow title={rows.likeTitle} events={rows.like} max={6} note={rows.likeNote} />
        <p className="ev-policy">
          <InfoIcon />
          <span>{LIKE_POLICY}</span>
        </p>
      </div>
    ) : null;
  const about = event.description ? (
    <section className="ev-section" aria-labelledby="ev-about">
      <h2 id="ev-about">About this event</h2>
      <p className="ev-prose">{event.description}</p>
    </section>
  ) : null;
  const lineup =
    preview?.lineup && preview.lineup.length > 0 ? (
      <section className="ev-section" aria-labelledby="ev-lineup">
        <h2 id="ev-lineup">Lineup</h2>
        {preview.lineup.map((person) => (
          <div className="ev-lineup" key={`${person.name}-${person.time}`}>
            <span className="ev-lineup-avatar" aria-hidden="true">
              {personInitials(person.name)}
            </span>
            <span className="ev-lineup-main">
              <span className="ev-lineup-name">{person.name}</span>
              {person.role ? <span className="ev-muted">{person.role}</span> : null}
            </span>
            {person.time ? <span className="ev-lineup-time">{person.time}</span> : null}
          </div>
        ))}
        <p className="ev-muted ev-lineup-note">Set times can change on the night.</p>
      </section>
    ) : null;
  const notes =
    preview?.notes && preview.notes.length > 0 ? (
      <section className="ev-section" aria-labelledby="ev-know">
        <h2 id="ev-know">Good to know</h2>
        <div className="ev-know-list">
          {preview.notes.map((item) => (
            <div className="ev-know" key={item.label}>
              <span className="ev-know-icon" aria-hidden="true">
                <InfoIcon />
              </span>
              <span>
                <span className="ev-muted">{item.label}</span>
                <span className="ev-know-value">{item.value}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    ) : null;
  const location = event.venue ? (
    <section className="ev-section" aria-labelledby="ev-location">
      <h2 id="ev-location">Location</h2>
      <div className="ev-map">
        <span className="ev-map-fallback" aria-hidden="true">
          <PinIcon />
        </span>
        <iframe
          className="ev-map-frame"
          title={`Map showing ${event.venue}`}
          src={mapEmbed}
          loading="lazy"
          referrerPolicy="no-referrer"
          allowFullScreen
        />
      </div>
      <p className="ev-loc-copy">
        <strong>{event.venue}</strong>
      </p>
      <p className="ev-loc-copy">
        <a className="ev-map-link" href={maps} target="_blank" rel="noopener noreferrer">
          Open in Maps
        </a>
      </p>
    </section>
  ) : null;
  const details = (
    <div className="ev-sections">
      {about}
      {lineup}
      {notes}
      {location}
    </div>
  );

  return (
    <EventShell>
      <main
        className={reason === "paused" ? "screen ev-page is-paused" : "screen ev-page"}
        data-sample-fallback={event.displayOnly ? "displayOnly" : undefined}
      >
        <div className="ev-layout">
          <div className="ev-left">
            <div className="ev-intro">
              <div className="poster ev-poster">
                {event.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- same poster treatment as the homepage
                  <img src={event.posterUrl} alt={`${event.title} event poster`} width={800} height={800} />
                ) : (
                  <span className="ev-poster-empty">No poster</span>
                )}
                <div className="ev-poster-nav">
                  <Link className="ev-float" href="/" aria-label="Back">
                    <BackIcon />
                  </Link>
                  <PosterMore />
                </div>
              </div>
            </div>
            {event.hostName ? (
              <aside className="ev-side" aria-label="Hosted by">
                <p className="ev-kicker">Hosted by</p>
                <HostCard name={event.hostName} />
              </aside>
            ) : null}
            {hostRow("desk")}
          </div>
          <div className="ev-main">
            {badge ? (
              <div className="ev-badges">
                <span className="ev-badge">{badge}</span>
              </div>
            ) : null}
            <BuyBar
              event={event}
              preview={preview}
              siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
            />
            <h1>{event.title}</h1>
            <div className="ev-notes">
              {event.postponed && event.status !== "cancelled" ? (
                <section role="status">
                  <h2 className="ev-section-title">Postponed</h2>
                  <p className="ev-prose">
                    This event has a new date. If you already hold a ticket, you can keep it or get the ticket price back.
                    People buying now are buying this date.
                  </p>
                </section>
              ) : null}
              {event.status === "cancelled" ? (
                <section role="status">
                  <h2 className="ev-section-title">This event was cancelled</h2>
                  <p className="ev-prose">
                    Your ticket price goes back to the Mobile Money wallet you paid with, within 14 working days. Fees are
                    non-refundable.
                  </p>
                </section>
              ) : null}
              {reason === "paused" ? (
                <p className="ev-notice" role="status">
                  <InfoIcon />
                  <span>
                    Tickets aren&apos;t on sale right now. The organiser has reached their current sales limit. Tickets you
                    already bought are safe.
                  </span>
                </p>
              ) : null}
              {reason === "sales_held" ? (
                <p className="ev-notice" role="status">
                  <InfoIcon />
                  <span>{checkoutMessage("sales_held")}</span>
                </p>
              ) : null}
              {reason === "ended" ? (
                <p className="ev-prose" role="status">
                  This event has ended.
                </p>
              ) : null}
              {reason === "sales_ended" ? (
                <p className="ev-prose" role="status">
                  Sales have ended for this event.
                </p>
              ) : null}
              {reason === "display_only" ? (
                <p className="ev-prose" role="status" data-sample-fallback="displayOnly">
                  Sample listing. Tickets are not on sale.
                </p>
              ) : null}
              {reason === "sold_out" || reason === "waitlist_offer" ? (
                <p className="ev-prose" role="status">
                  Sold out.
                </p>
              ) : null}
              {reason === "waitlist_joined" ? (
                <p className="ev-prose" role="status">
                  You&apos;re on the waitlist.
                </p>
              ) : null}
            </div>
            {schedule ? (
              <div className="ev-schedule">
                <div className="ev-when-phone">
                  <span className="ev-row-icon">
                    <CalIcon />
                  </span>
                  <b>{schedule.phoneStart}</b>
                  {schedule.phoneEnd ? <span className="ev-muted">{schedule.phoneEnd}</span> : null}
                </div>
                <div className="ev-block ev-block-desk">
                  <span className="ev-datebox">
                    <span className="ev-datebox-month">{schedule.month}</span>
                    <span className="ev-datebox-day">{schedule.day}</span>
                  </span>
                  <span>
                    <span className="ev-block-title">{schedule.desktopDate}</span>
                    <span className="ev-muted">{schedule.desktopTime}</span>
                  </span>
                </div>
              </div>
            ) : null}
            {event.venue ? (
              <div className="ev-place">
                <div className="ev-place-phone">
                  <span className="ev-row-icon">
                    <PinIcon />
                  </span>
                  <b>{event.venue}</b>
                  <a className="ev-map-link" href={maps} target="_blank" rel="noopener noreferrer">
                    Map
                  </a>
                </div>
                <div className="ev-block ev-block-desk">
                  <span className="ev-datebox ev-pinbox">
                    <PinIcon />
                  </span>
                  <span>
                    <span className="ev-block-title">{event.venue}</span>
                    <span className="ev-muted">
                      {city ? `${city} · ` : null}
                      <a className="ev-map-link" href={maps} target="_blank" rel="noopener noreferrer">
                        Open in Maps
                      </a>
                    </span>
                  </span>
                </div>
              </div>
            ) : null}
            <EventActions
              title={event.title}
              slug={event.slug}
              startsAt={event.startsAt}
              endsAt={event.endsAt}
              venue={event.venue}
              whenLabel={schedule?.sheetWhen ?? ""}
            />
            {event.hostName ? (
              <div className="ev-host-phone">
                <HostCard name={event.hostName} chevron />
              </div>
            ) : null}
            {reason === "open" && event.whatsappSales ? (
              <a className="ev-wa" href={whatsappEventLink(event.slug)}>
                <ChatIcon />
                Get tickets on WhatsApp
              </a>
            ) : null}
            {hostRow("phone")}
            {details}
          </div>
          {/* "More like this" always closes the event content, below About and Location, on every screen size. */}
          {likeRow}
          <div className="ev-report-slot">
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
      </main>
    </EventShell>
  );
}

export function EventSkeleton() {
  return (
    <EventShell>
      <main className="screen ev-page" aria-busy="true" aria-label="Loading event">
        <div className="ev-main">
          <div className="poster" />
          <Skeleton label="Loading event" />
        </div>
      </main>
    </EventShell>
  );
}
