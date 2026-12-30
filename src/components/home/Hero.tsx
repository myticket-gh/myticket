"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";

import { CITIES, buildHome, type CityId, type HomeEvent } from "@/lib/events/home";
import "@/styles/hero.css";

import { ChevronIcon } from "./icons";

function asCity(city: string): CityId {
  return (CITIES as readonly string[]).includes(city) ? (city as CityId) : "Accra";
}

const NEAR_TERM_MS = 180 * 24 * 60 * 60 * 1000;

function heroEvents(city: string): HomeEvent[] {
  const now = new Date();
  const nowMs = now.getTime();
  const horizonMs = nowMs + NEAR_TERM_MS;
  const home = buildHome(now, asCity(city));
  const seen = new Set<string>();
  const nearTerm: HomeEvent[] = [];
  const later: HomeEvent[] = [];
  for (const event of [...home.featured, ...home.weekend, ...home.events]) {
    if (!event.href || seen.has(event.id)) continue;
    const startsMs = Date.parse(event.startsAt);
    // Keep events whose date cannot be parsed; only hide events known to have started.
    if (!Number.isNaN(startsMs) && startsMs <= nowMs) continue;
    seen.add(event.id);
    if (Number.isNaN(startsMs) || startsMs <= horizonMs) nearTerm.push(event);
    else later.push(event);
  }
  return [...nearTerm, ...later].slice(0, 6);
}

function posterAlt(title: string): string {
  return `${title} event poster`;
}

/** How many cards peek out behind the front card. */
const PEEK = 2;
const SWIPE_DISTANCE = 48;
const FLICK_VELOCITY = 0.45; // px per ms

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastT: number;
  velocity: number;
  axis: "none" | "x" | "y";
  moved: boolean;
};

export function Hero({ city, cityOpen, onOpenCity }: { city: string; cityOpen: boolean; onOpenCity: () => void }) {
  const events = useMemo(() => heroEvents(city), [city]);
  const count = events.length;
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const dragged = useRef(false);
  const [index, setIndex] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(0);

  // Move focus only after keyboard navigation has committed the new front card.
  useLayoutEffect(() => {
    if (keyboardFocus === 0) return;
    deck.current?.querySelector<HTMLElement>('.hm-hero-card[data-deck-pos="0"]')?.focus({ preventScroll: true });
  }, [keyboardFocus]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setIndex(0);
    setDx(0);
  }, [city]);

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return;
      setIndex(((next % count) + count) % count);
      setDx(0);
    },
    [count],
  );

  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (count < 2) return;
    dragged.current = false;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
      axis: "none",
      moved: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const node = deck.current;
    if (!state || !node || state.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - state.startX;
    const deltaY = event.clientY - state.startY;
    if (state.axis === "none") {
      if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) return;
      // Let vertical page scrolling win when the gesture is mostly vertical.
      state.axis = Math.abs(deltaX) > Math.abs(deltaY) ? "x" : "y";
      if (state.axis === "x") {
        state.moved = true;
        try {
          node.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best-effort.
        }
        setDragging(true);
      }
    }
    if (state.axis !== "x") return;
    const dt = Math.max(1, event.timeStamp - state.lastT);
    state.velocity = (event.clientX - state.lastX) / dt;
    state.lastX = event.clientX;
    state.lastT = event.timeStamp;
    // Follow the finger 1:1, with light resistance past the card width.
    const limit = node.clientWidth || 240;
    const eased = Math.abs(deltaX) > limit ? Math.sign(deltaX) * (limit + (Math.abs(deltaX) - limit) * 0.3) : deltaX;
    setDx(eased);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const node = deck.current;
    if (!state || state.pointerId !== event.pointerId) return;
    drag.current = null;
    if (node?.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    setDragging(false);
    if (!state.moved) {
      setDx(0);
      return;
    }
    dragged.current = true;
    const deltaX = event.clientX - state.startX;
    const flick = Math.abs(state.velocity) > FLICK_VELOCITY;
    if (deltaX <= -SWIPE_DISTANCE || (flick && state.velocity < 0 && deltaX < -12)) {
      next();
    } else if (deltaX >= SWIPE_DISTANCE || (flick && state.velocity > 0 && deltaX > 12)) {
      prev();
    } else {
      setDx(0);
    }
  }

  function onCardClick(click: MouseEvent<HTMLAnchorElement>, position: number) {
    if (dragged.current) {
      click.preventDefault();
      dragged.current = false;
      return;
    }
    if (position !== 0) {
      // Tapping a peeking card brings it to the front instead of navigating.
      click.preventDefault();
      goTo(index + position);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (count === 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    let target: (current: number) => number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        target = (current) => current + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        target = (current) => current - 1;
        break;
      case "Home":
        target = () => 0;
        break;
      case "End":
        target = () => count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setIndex((current) => ((target(current) % count) + count) % count);
    setDx(0);
    setKeyboardFocus((request) => request + 1);
  }

  const active = events[index];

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
          <a
            className="hm-btn"
            href="#events"
            onClick={(click) => {
              click.preventDefault();
              document.getElementById("events")?.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
              });
            }}
          >
            Explore events
          </a>
        </div>
        {count > 0 && active ? (
          <div
            className="hm-hero-cards hm-hero-deck-wrap"
            role="group"
            aria-roledescription="card deck"
            aria-label={`Events in ${city}`}
          >
            <div
              className={dragging ? "hm-hero-deck is-dragging" : "hm-hero-deck"}
              ref={deck}
              data-reduce-motion={reduceMotion ? "true" : undefined}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDragStart={(event) => event.preventDefault()}
              onKeyDown={onKeyDown}
            >
              {events.map((event, eventIndex) => {
                const position = (eventIndex - index + count) % count;
                const visible = position <= PEEK;
                const isFront = position === 0;
                const style = {
                  "--deck-pos": String(position),
                  "--deck-drag": isFront ? `${dx}px` : "0px",
                  "--deck-tilt": isFront ? `${Math.max(-14, Math.min(14, dx / 14))}deg` : "0deg",
                  zIndex: count - position,
                } as CSSProperties;
                return (
                  <Link
                    key={event.id}
                    className="hm-hero-card"
                    href={event.href ?? "/events"}
                    data-hero-slide=""
                    data-deck-pos={visible ? String(position) : "hidden"}
                    data-active={isFront ? "true" : "false"}
                    aria-hidden={isFront ? undefined : true}
                    tabIndex={isFront ? 0 : -1}
                    draggable={false}
                    style={style}
                    onDragStart={(dragEvent) => dragEvent.preventDefault()}
                    onClick={(click) => onCardClick(click, position)}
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
                );
              })}
            </div>
            {count > 1 ? (
              <div className="hm-hero-controls">
                <button type="button" className="hm-hero-nav" aria-label="Previous hero event" onClick={prev}>
                  ‹
                </button>
                <div className="hm-hero-dots" aria-label="Event cards">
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
                <button type="button" className="hm-hero-nav" aria-label="Next hero event" onClick={next}>
                  ›
                </button>
              </div>
            ) : null}
            <p className="hm-sr" aria-live="polite">
              {index + 1} of {count}: {active.title}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
