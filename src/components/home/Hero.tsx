"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import { CITIES, buildHome, type CityId, type HomeEvent } from "@/lib/events/home";
import "@/styles/hero.css";

import { ChevronIcon } from "./icons";

function asCity(city: string): CityId {
  return (CITIES as readonly string[]).includes(city) ? (city as CityId) : "Accra";
}

function heroEvents(city: string): HomeEvent[] {
  const home = buildHome(new Date(), asCity(city));
  const seen = new Set<string>();
  const picked: HomeEvent[] = [];
  for (const event of [...home.featured, ...home.weekend, ...home.events]) {
    if (!event.href || seen.has(event.id)) continue;
    seen.add(event.id);
    picked.push(event);
    if (picked.length >= 6) break;
  }
  return picked;
}

function posterAlt(title: string): string {
  return `${title} event poster`;
}

export function Hero({ city, cityOpen, onOpenCity }: { city: string; cityOpen: boolean; onOpenCity: () => void }) {
  const events = useMemo(() => heroEvents(city), [city]);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startScroll: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setIndex(0);
    const node = track.current;
    if (node) node.scrollLeft = 0;
  }, [city]);

  const publishIndex = useCallback(() => {
    const node = track.current;
    if (!node || events.length === 0) return;
    const slides = [...node.querySelectorAll<HTMLElement>("[data-hero-slide]")];
    const first = slides[0];
    const second = slides[1];
    const size = !first ? node.clientWidth : !second ? first.offsetWidth : second.offsetLeft - first.offsetLeft || first.offsetWidth;
    const next = Math.max(0, Math.min(events.length - 1, Math.round(node.scrollLeft / Math.max(size, 1))));
    setIndex((current) => (current === next ? current : next));
  }, [events.length]);

  const goTo = useCallback(
    (next: number) => {
      const node = track.current;
      if (!node || events.length === 0) return;
      const clamped = Math.max(0, Math.min(events.length - 1, next));
      const slides = [...node.querySelectorAll<HTMLElement>("[data-hero-slide]")];
      const target = slides[clamped];
      if (!target) return;
      node.scrollTo({ left: target.offsetLeft - slides[0]!.offsetLeft, behavior: reduceMotion ? "auto" : "smooth" });
      setIndex(clamped);
    },
    [events.length, reduceMotion],
  );

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const node = track.current;
    if (!node) return;
    dragged.current = false;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startScroll: node.scrollLeft, moved: false };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const node = track.current;
    if (!state || !node || state.pointerId !== event.pointerId) return;
    const delta = event.clientX - state.startX;
    if (!state.moved && Math.abs(delta) <= 8) return;
    if (!state.moved) {
      state.moved = true;
      node.setPointerCapture(event.pointerId);
    }
    node.scrollLeft = state.startScroll - delta;
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const node = track.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragged.current = state.moved;
    drag.current = null;
    if (node?.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    publishIndex();
    if (state.moved) goTo(indexFromScroll());
  }

  function indexFromScroll(): number {
    const node = track.current;
    if (!node || events.length === 0) return 0;
    const slides = [...node.querySelectorAll<HTMLElement>("[data-hero-slide]")];
    const first = slides[0];
    const second = slides[1];
    const size = !first ? node.clientWidth : !second ? first.offsetWidth : second.offsetLeft - first.offsetLeft || first.offsetWidth;
    return Math.max(0, Math.min(events.length - 1, Math.round(node.scrollLeft / Math.max(size, 1))));
  }

  return (
    <section className="hm-hero" aria-labelledby="hm-hero-heading">
      <div className="hm-hero-grain" aria-hidden="true" />
      <div className="hm-wrap hm-hero-wrap">
        <div className="hm-hero-copy">
          <h1 id="hm-hero-heading" className="hm-hero-h" aria-labelledby="hm-hero-words hm-city-name">
            <span id="hm-hero-words">
              What’s on
              <br />
              in
            </span>{" "}
            <button
              type="button"
              className="hm-city-btn"
              aria-haspopup="dialog"
              aria-expanded={cityOpen}
              aria-controls="hm-city-sheet"
              aria-label={`${city}, change city`}
              onClick={onOpenCity}
            >
              <span id="hm-city-name" className="hm-city-name">
                {city}
              </span>
              <ChevronIcon />
            </button>
          </h1>
          <p className="hm-lede">Concerts, parties, comedy and more. Prices include all fees.</p>
          <a className="hm-btn" href="#events">
            Explore events
          </a>
        </div>
        {events.length > 0 ? (
          <div className="hm-hero-cards" aria-roledescription="carousel" aria-label={`Events in ${city}`}>
            <div
              className="hm-hero-track"
              ref={track}
              tabIndex={0}
              onScroll={publishIndex}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDragStart={(event) => event.preventDefault()}
              onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  goTo(index + 1);
                }
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  goTo(index - 1);
                }
              }}
            >
              {events.map((event, eventIndex) => (
                <Link
                  key={event.id}
                  className="hm-hero-card"
                  href={event.href ?? "/events"}
                  data-hero-slide=""
                  draggable={false}
                  aria-label={`${event.title}, ${event.whenLabel}`}
                  onDragStart={(event) => event.preventDefault()}
                  onClick={(click: MouseEvent<HTMLAnchorElement>) => {
                    if (dragged.current) {
                      click.preventDefault();
                      dragged.current = false;
                    }
                  }}
                >
                  <span className="hm-hero-card-poster">
                    {event.poster ? (
                      <Image
                        src={event.poster}
                        alt={posterAlt(event.title)}
                        width={event.posterWidth}
                        height={event.posterHeight}
                        unoptimized
                        draggable={false}
                        priority={eventIndex === 0}
                        onDragStart={(dragEvent) => dragEvent.preventDefault()}
                      />
                    ) : (
                      <span className="hm-hero-card-fallback" aria-hidden="true" />
                    )}
                  </span>
                  <span className="hm-hero-card-body">
                    <span className="hm-hero-card-when">{event.whenLabel}</span>
                    <span className="hm-hero-card-title">{event.title}</span>
                    <span className="hm-hero-card-where">{event.venue}</span>
                    <span className="hm-hero-card-price">{event.priceLabel}</span>
                  </span>
                </Link>
              ))}
            </div>
            <div className="hm-hero-controls">
              <button
                type="button"
                className="hm-hero-nav"
                aria-label="Previous hero event"
                aria-disabled={index <= 0}
                onClick={() => goTo(index - 1)}
              >
                ‹
              </button>
              <div className="hm-hero-dots" aria-label="Hero events">
                {events.map((event, eventIndex) => (
                  <button
                    key={event.id}
                    type="button"
                    className="hm-hero-dot"
                    aria-current={eventIndex === index ? "true" : undefined}
                    aria-label={`Show ${event.title}`}
                    onClick={() => goTo(eventIndex)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="hm-hero-nav"
                aria-label="Next hero event"
                aria-disabled={index >= events.length - 1}
                onClick={() => goTo(index + 1)}
              >
                ›
              </button>
            </div>
            <p className="hm-sr" aria-live="polite">
              {index + 1} of {events.length}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
