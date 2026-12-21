/* eslint-disable @next/next/no-img-element -- plain img, same as the homepage posters */
import Link from "next/link";

import { PosterArt } from "@/components/discover/PosterArt";
import type { DiscoverEvent } from "@/lib/discover/types";

export function EventCard({
  event,
  poster = 64,
  freeBadge = false,
}: {
  event: DiscoverEvent;
  poster?: 64 | 72;
  freeBadge?: boolean;
}) {
  const price = event.soldOut ? "Sold out" : event.priceLabel;
  const badge = event.soldOut ? "sold" : event.pricePesewas <= 0 && !event.soldOut && freeBadge ? "free" : "";
  return (
    <Link className={`ds-card ds-poster-${poster}`} href={event.href}>
      <span className="ds-poster">
        {event.featured ? <span className="ds-badge ds-badge-gold ds-featured-art">Featured</span> : null}
        {event.art ? (
          <PosterArt art={event.art} label={event.title} />
        ) : event.posterSrc ? (
          <img src={event.posterSrc} alt="" width={800} height={800} />
        ) : (
          <span className="ds-art ds-art-ink" aria-hidden="true" />
        )}
      </span>
      <span className="ds-card-body">
        <span className="ds-when">{event.whenLabel}</span>
        <span className="ds-title">{event.title}</span>
        <span className="ds-venue">{event.venue}</span>
        {event.featured ? <span className="ds-badge ds-badge-gold ds-featured-inline">Featured</span> : null}
      </span>
      {badge === "free" ? (
        <span className="ds-badge ds-badge-free">Free</span>
      ) : badge === "sold" ? (
        <span className="ds-badge ds-badge-sold">Sold out</span>
      ) : (
        <span className="ds-price">{price}</span>
      )}
    </Link>
  );
}

export function EventList({
  events,
  poster = 64,
  freeBadge = false,
}: {
  events: DiscoverEvent[];
  poster?: 64 | 72;
  freeBadge?: boolean;
}) {
  return (
    <ul className="ds-list">
      {events.map((event) => (
        <li key={event.id}>
          <EventCard event={event} poster={poster} freeBadge={freeBadge} />
        </li>
      ))}
    </ul>
  );
}
