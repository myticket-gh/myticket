"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

import { clampFeaturedIndex, type HomeEvent } from "@/lib/events/home";

import { EventCard } from "./EventCard";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

type Pager = { index: number; fits: boolean; atStart: boolean; atEnd: boolean };

function readPager(node: HTMLUListElement, count: number): Pager {
  const fits = count <= 1 || node.scrollWidth <= node.clientWidth + 2;
  const slides = [...node.children] as HTMLElement[];
  const first = slides[0];
  const second = slides[1];
  const size = !first
    ? Math.max(node.clientWidth, 1)
    : !second
      ? Math.max(first.offsetWidth, 1)
      : Math.max(second.offsetLeft - first.offsetLeft, first.offsetWidth, 1);
  return {
    fits,
    atStart: node.scrollLeft <= 4,
    atEnd: fits || node.scrollLeft + node.clientWidth >= node.scrollWidth - 4,
    index: clampFeaturedIndex(Math.round(node.scrollLeft / size), count),
  };
}

export function FeaturedRow({ events }: { events: HomeEvent[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [pager, setPager] = useState<Pager>({ index: 0, fits: events.length <= 1, atStart: true, atEnd: events.length <= 1 });
  const shown = clampFeaturedIndex(pager.index, events.length);
  if (shown !== pager.index) setPager((current) => ({ ...current, index: shown }));

  function publish(node: HTMLUListElement) {
    const next = readPager(node, events.length);
    setPager((current) =>
      current.index === next.index && current.fits === next.fits && current.atStart === next.atStart && current.atEnd === next.atEnd
        ? current
        : next,
    );
  }

  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const apply = () => {
      const current = track.current;
      if (!current) return;
      const maxScroll = Math.max(0, current.scrollWidth - current.clientWidth);
      if (current.scrollLeft > maxScroll) current.scrollLeft = maxScroll;
      const next = readPager(current, events.length);
      setPager((currentPager) =>
        currentPager.index === next.index &&
        currentPager.fits === next.fits &&
        currentPager.atStart === next.atStart &&
        currentPager.atEnd === next.atEnd
          ? currentPager
          : next,
      );
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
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
    publish(node);
  }

  function move(direction: -1 | 1) {
    const node = track.current;
    if (!node) return;
    const current = readPager(node, events.length);
    if (direction < 0 && current.atStart) return;
    if (direction > 0 && current.atEnd) return;
    node.scrollBy({ left: direction * stepSize(), behavior: "auto" });
  }

  return (
    <section className="hm-sec hm-wrap hm-featured" aria-labelledby="hm-featured-heading">
      <div className="hm-feat-head">
        <h2 id="hm-featured-heading">Featured</h2>
        <Link className="hm-show-all" href="/events">
          Show all
        </Link>
      </div>
      <ul className="hm-track" ref={track} onScroll={sync} tabIndex={0} aria-label="Featured events">
        {events.map((event, eventIndex) => (
          <li key={event.id} aria-label={`${eventIndex + 1} of ${events.length}`}>
            <EventCard event={event} layout="featured" />
          </li>
        ))}
      </ul>
      <div className="hm-f-controls" hidden={pager.fits || events.length <= 1}>
        <span className="hm-f-count" aria-live="polite">
          {shown + 1} of {events.length}
        </span>
        <div>
          <button
            type="button"
            className="hm-icon-btn"
            aria-label="Previous featured event"
            aria-disabled={pager.atStart}
            onClick={() => move(-1)}
          >
            <ChevronLeftIcon />
          </button>
          <button type="button" className="hm-icon-btn" aria-label="Next featured event" aria-disabled={pager.atEnd} onClick={() => move(1)}>
            <ChevronRightIcon />
          </button>
        </div>
      </div>
    </section>
  );
}
