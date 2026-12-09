"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { clampFeaturedIndex, type HomeEvent } from "@/lib/events/home";

import { EventCard } from "./EventCard";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

export function FeaturedRow({ events }: { events: HomeEvent[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const shown = clampFeaturedIndex(index, events.length);
  if (shown !== index) setIndex(shown);
  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const maxScroll = Math.max(0, node.scrollWidth - node.clientWidth);
    if (node.scrollLeft > maxScroll) node.scrollLeft = maxScroll;
  }, [events.length]);
  if (events.length === 0) return null;

  function stepSize(): number {
    const node = track.current;
    if (!node) return 1;
    const slides = [...node.children] as HTMLElement[];
    const first = slides[0];
    const second = slides[1];
    if (!first) return node.clientWidth;
    if (!second) return first.offsetWidth;
    return second.offsetLeft - first.offsetLeft || first.offsetWidth;
  }

  function sync() {
    const node = track.current;
    if (!node) return;
    const size = Math.max(stepSize(), 1);
    const next = Math.max(0, Math.min(events.length - 1, Math.round(node.scrollLeft / size)));
    setIndex(next);
  }

  function move(direction: -1 | 1) {
    track.current?.scrollBy({ left: direction * stepSize(), behavior: "auto" });
  }

  return (
    <section className="hm-sec hm-wrap hm-featured" aria-labelledby="hm-featured-heading">
      <div className="hm-feat-head">
        <h2 id="hm-featured-heading">Featured</h2>
        <p className="hm-feat-note">Paid placements</p>
      </div>
      <ul className="hm-track" ref={track} onScroll={sync} tabIndex={0} aria-label="Featured events">
        {events.map((event, eventIndex) => (
          <li key={event.id} aria-label={`${eventIndex + 1} of ${events.length}`}>
            <EventCard event={event} layout="featured" />
          </li>
        ))}
      </ul>
      <div className="hm-f-controls">
        <span className="hm-f-count" aria-live="polite">
          {shown + 1} of {events.length}
        </span>
        <div>
          <button type="button" className="hm-icon-btn" aria-label="Previous featured event" onClick={() => move(-1)} disabled={shown === 0}>
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="hm-icon-btn"
            aria-label="Next featured event"
            onClick={() => move(1)}
            disabled={shown >= events.length - 1}
          >
            <ChevronRightIcon />
          </button>
        </div>
      </div>
    </section>
  );
}
