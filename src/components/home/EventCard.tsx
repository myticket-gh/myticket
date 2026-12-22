/* eslint-disable @next/next/no-img-element -- plain img, no image optimizer in this step */
import Link from "next/link";

import type { HomeEvent } from "@/lib/events/home";

type Layout = "grid" | "list" | "featured";

const POSTER_LINE: Record<string, { lines: "2" | "3"; ink: string }> = {
  p01: { lines: "3", ink: "#111111" },
  p02: { lines: "3", ink: "#fbe47e" },
  p03: { lines: "3", ink: "#edfde3" },
  p04: { lines: "2", ink: "#fff3ff" },
  p05: { lines: "3", ink: "#230700" },
  p06: { lines: "2", ink: "#ffffff" },
  p07: { lines: "3", ink: "#100f0a" },
  p08: { lines: "2", ink: "#f9ffff" },
  p09: { lines: "3", ink: "#000f1e" },
  p10: { lines: "2", ink: "#fac903" },
  p11: { lines: "3", ink: "#040402" },
  p12: { lines: "3", ink: "#fffcd8" },
  p13: { lines: "2", ink: "#072d40" },
  p14: { lines: "3", ink: "#ffe099" },
  p15: { lines: "3", ink: "#f4ebd8" },
  p16: { lines: "3", ink: "#f6f1e7" },
  p17: { lines: "3", ink: "#fff4e0" },
  p18: { lines: "3", ink: "#1c2430" },
  p19: { lines: "3", ink: "#f8e7c0" },
};

export function posterPlace(venue: string): string {
  const comma = venue.indexOf(",");
  return comma === -1 ? venue : venue.slice(0, comma).trim();
}

function posterLine(poster: string | null): { lines: "2" | "3" | "fallback"; ink?: string } {
  const key = poster?.match(/\/(p\d\d)\.jpg$/)?.[1];
  if (!key || !POSTER_LINE[key]) return { lines: "fallback" };
  return POSTER_LINE[key];
}

export function EventCard({ event, layout }: { event: HomeEvent; layout: Layout }) {
  const className = ["hm-card", `hm-card-${layout}`, layout === "featured" ? "hm-featured-card" : ""]
    .filter(Boolean)
    .join(" ");
  const line = posterLine(event.poster);
  const body = (
    <>
      <span className="hm-poster" data-lines={line.lines}>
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
        {layout === "featured" ? <span className="hm-feat-badge">Featured</span> : null}
        {layout === "list" ? null : (
          <span className="hm-poster-line" style={line.ink ? { color: line.ink } : undefined} aria-hidden="true">
            <span className="hm-poster-date">{event.dayLabel}</span>
            <span className="hm-poster-dot"> · </span>
            <span className="hm-poster-venue">{posterPlace(event.venue)}</span>
          </span>
        )}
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
