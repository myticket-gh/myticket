/* eslint-disable @next/next/no-img-element -- plain img, no image optimizer in this step */
import Link from "next/link";

import type { HomeEvent } from "@/lib/events/home";

type Layout = "grid" | "list" | "featured";

export function EventCard({ event, layout }: { event: HomeEvent; layout: Layout }) {
  const className = ["hm-card", `hm-card-${layout}`, layout === "featured" ? "hm-featured-card" : ""]
    .filter(Boolean)
    .join(" ");
  const body = (
    <>
      <span className="hm-poster">
        {event.poster ? (
          <img
            src={event.poster}
            alt=""
            width={event.posterWidth}
            height={event.posterHeight}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="hm-poster-fallback" />
        )}
        <span className="hm-example-badge">{event.exampleLabel}</span>
      </span>
      <span className="hm-card-body">
        <span className="hm-when">{layout === "list" ? event.timeLabel : event.whenLabel}</span>
        <span className="hm-title" title={event.title}>
          {event.title}
        </span>
        <span className="hm-where" title={event.venue}>
          {event.venue}
        </span>
        <span className="hm-price">{event.priceLabel}</span>
      </span>
    </>
  );
  if (event.href) {
    return (
      <Link className={className} href={event.href}>
        {body}
      </Link>
    );
  }
  return <article className={className}>{body}</article>;
}
