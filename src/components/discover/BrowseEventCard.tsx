/* eslint-disable @next/next/no-img-element -- plain img, same as the homepage posters */
import Link from "next/link";

import { PosterArt } from "@/components/discover/PosterArt";
import type { DiscoverEvent } from "@/lib/discover/types";

export function BrowseEventCard({ event }: { event: DiscoverEvent }) {
  const price = event.soldOut ? "Sold out" : event.pricePesewas <= 0 ? "Free" : event.priceLabel;
  return (
    <Link className="br-card" href={event.href}>
      <span className="br-thumb">
        {event.featured ? (
          <span className="br-featured">
            <span className="br-featured-dot" aria-hidden="true" />
            Featured
          </span>
        ) : null}
        {event.art ? (
          <PosterArt art={event.art} label={event.title} />
        ) : event.posterSrc ? (
          <img src={event.posterSrc} alt="" width={800} height={800} />
        ) : (
          <span className="br-thumb-fallback" aria-hidden="true" />
        )}
      </span>
      <span className="br-card-body">
        <span className="br-when">{event.whenLabel}</span>
        <span className="br-title" title={event.title}>
          {event.title}
        </span>
        <span className="br-venue" title={`${event.venue} · ${event.city}`}>
          {event.venue} · {event.city}
        </span>
        <span className="br-price">{price}</span>
      </span>
    </Link>
  );
}

export function BrowseEventList({ events }: { events: DiscoverEvent[] }) {
  return (
    <ul className="br-list">
      {events.map((event) => (
        <li key={event.id}>
          <BrowseEventCard event={event} />
        </li>
      ))}
    </ul>
  );
}
