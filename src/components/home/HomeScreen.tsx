"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteMenu } from "@/components/shell/SiteMenu";
import { useNavSession } from "@/components/shell/use-nav-session";
import { useTicketHref } from "@/components/shell/use-ticket-href";
import {
  CITIES,
  displayedLists,
  eventCountLabel,
  liveCount,
  projectHome,
  searchSuggestions,
  weekCountLabel,
  type CityId,
  type HomeEvent,
  type HomeModel,
  type PriceBand,
  type WhenFilter,
  type CategoryId,
} from "@/lib/events/home";

import { CategoryIcon, ChevronRightIcon } from "./icons";
import { EventCard } from "./EventCard";
import { FeaturedRow } from "./FeaturedRow";
import { FilterBar } from "./FilterBar";
import { Hero } from "./Hero";
import { SellBand } from "./SellBand";
import { Sheet } from "./Sheet";

const FEATURED_HORIZON_MS = 180 * 24 * 60 * 60 * 1000;

/**
 * Featured carousel: never show an event that already started, and prefer events
 * in the next six months so a yearly event that rolled into next year (and reads
 * like a past date) does not appear while nearer events exist.
 */
function featuredEvents(events: HomeEvent[], now: Date): HomeEvent[] {
  const nowMs = now.getTime();
  const upcoming = events.filter((event) => {
    const startsMs = Date.parse(event.startsAt);
    // Keep events whose date cannot be parsed; only hide events known to have started.
    return Number.isNaN(startsMs) || startsMs > nowMs;
  });
  const nearTerm = upcoming.filter((event) => {
    const startsMs = Date.parse(event.startsAt);
    return Number.isNaN(startsMs) || startsMs <= nowMs + FEATURED_HORIZON_MS;
  });
  return nearTerm.length > 0 ? nearTerm : upcoming;
}

export function HomeScreen({ home, signedIn, accountName = "" }: { home: HomeModel; signedIn: boolean; accountName?: string }) {
  const [city, setCity] = useState<CityId>(home.city);
  const [when, setWhen] = useState<WhenFilter>({ kind: "any" });
  const [category, setCategory] = useState<CategoryId | "any">("any");
  const [price, setPrice] = useState<PriceBand>("any");
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const ticket = useTicketHref();
  const session = useNavSession(signedIn, accountName);
  const signedInNow = signedIn || session.signedIn;

  const now = useMemo(() => new Date(home.now), [home.now]);
  const lists = displayedLists(home, { city, when, category, price, query });
  const catalogue = projectHome(
    home.events.filter((event) => event.city === city),
    city,
    now,
  );
  const cityCounts = CITIES.map((name) => ({
    city: name,
    count: home.events.filter((event) => event.city === name).length,
  }));
  const count = liveCount(lists.featured, lists.weekend, lists.comingUp);
  const filtered =
    when.kind !== "any" || category !== "any" || price !== "any" || query.trim() !== "";
  const nothingListed = lists.featured.length === 0 && count === 0;
  const visibleDays = showMore ? lists.comingUp : lists.comingUp.slice(0, 3);
  const suggestions = searchSuggestions(home.events, city, query);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeCity = useCallback(() => setCityOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  function chooseCity(next: CityId) {
    setCity(next);
    setWhen({ kind: "any" });
    setCategory("any");
    setPrice("any");
    setQuery("");
    setShowMore(false);
    setCityOpen(false);
  }

  function clearFilters() {
    setWhen({ kind: "any" });
    setCategory("any");
    setPrice("any");
    setQuery("");
    setShowMore(false);
  }

  return (
    <div className="hm-root hm-home">
      <SiteHeader
        signedIn={signedInNow}
        accountName={session.name || accountName}
        query={query}
        menuOpen={menuOpen}
        onQuery={(value) => {
          setQuery(value);
          setShowMore(false);
        }}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <main>
        <Hero city={city} cityOpen={cityOpen} onOpenCity={() => setCityOpen(true)} />
        <FeaturedRow events={featuredEvents(lists.featured, now)} />
        <div className="hm-sec hm-wrap" id="events">
          <FilterBar
            when={when}
            category={category}
            price={price}
            query={query}
            count={count}
            onWhen={(next) => {
              setWhen(next);
              setShowMore(false);
            }}
            onCategory={(next) => {
              setCategory(next);
              setShowMore(false);
            }}
            onPrice={(next) => {
              setPrice(next);
              setShowMore(false);
            }}
            onClearQuery={() => setQuery("")}
            onClear={clearFilters}
          />
        </div>
        <section className="hm-sec hm-wrap" id="weekend" aria-labelledby="hm-weekend-heading">
          <div className="hm-sec-head">
            <h2 id="hm-weekend-heading">This weekend</h2>
            <Link className="hm-show-all" href="/events">
              Show all
            </Link>
          </div>
          {lists.weekend.length > 0 ? (
            <ul className="hm-grid">
              {lists.weekend.map((event) => (
                <li key={event.id}>
                  <EventCard event={event} layout="grid" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="hm-empty">
              <p>{nothingListed && !filtered ? `No events in ${city}.` : "Nothing this weekend."}</p>
              {nothingListed && city !== "Accra" ? (
                <button type="button" className="hm-btn" onClick={() => chooseCity("Accra")}>
                  Show Accra events
                </button>
              ) : null}
              {nothingListed && filtered ? (
                <button type="button" className="hm-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>
          )}
        </section>
        <section className="hm-sec hm-wrap" aria-labelledby="hm-category-heading">
          <h2 id="hm-category-heading">Browse by category</h2>
          <ul className="hm-cats">
            {catalogue.categoryCounts.map((item) => (
              <li key={item.id}>
                <Link className="hm-cat" href={`/category/${item.id}`} title={item.name}>
                  <span className="hm-cat-icon">
                    <CategoryIcon id={item.id} />
                  </span>
                  <span className="hm-cat-text">
                    <span className="hm-cat-name">{item.name}</span>
                    <span className="hm-meta">
                      <span className="hm-cat-nb">{eventCountLabel(item.count)}</span>
                      {" · "}
                      <span className="hm-cat-nb">{weekCountLabel(item.thisWeek)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {lists.comingUp.length > 0 ? (
          <section className="hm-sec hm-wrap" aria-labelledby="hm-coming-heading">
            <div className="hm-sec-head">
              <h2 id="hm-coming-heading">Coming up</h2>
              <Link className="hm-show-all" href="/events">
                Show all
              </Link>
            </div>
            {visibleDays.map((day) => (
              <div className="hm-day" key={day.dayKey}>
                <h3>{day.label}</h3>
                <ul className="hm-list">
                  {day.events.map((event) => (
                    <li key={event.id}>
                      <EventCard event={event} layout="list" />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {lists.comingUp.length > 3 && !showMore ? (
              <button type="button" className="hm-btn hm-btn-soft hm-more" onClick={() => setShowMore(true)}>
                Show more
              </button>
            ) : null}
          </section>
        ) : null}
        <section className="hm-sec hm-wrap" aria-labelledby="hm-cities-heading">
          <h2 id="hm-cities-heading">Other cities</h2>
          <ul className="hm-cities">
            {cityCounts
              .filter((item) => item.city !== city)
              .map((item) => (
                <li key={item.city}>
                  <button type="button" className="hm-city-tile" onClick={() => chooseCity(item.city)}>
                    <span className="hm-city-tile-name">{item.city}</span>
                    <span className="hm-meta">{eventCountLabel(item.count)}</span>
                    <ChevronRightIcon />
                  </button>
                </li>
              ))}
          </ul>
        </section>
        <SellBand />
      </main>
      <SiteFooter counts={cityCounts} onCity={chooseCity} />
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="hm-menu-sheet" variant="menu" onClose={closeMenu}>
        <SiteMenu
          signedIn={signedInNow}
          showTicket={signedInNow || ticket.cached}
          ticketHref={signedInNow ? "/tickets" : ticket.href}
          onClose={closeMenu}
        />
      </Sheet>
      <Sheet open={cityOpen} title="Choose a city" from="bottom" sheetId="hm-city-sheet" onClose={closeCity}>
        <div className="hm-sheet-nav">
          {CITIES.map((name) => (
            <button key={name} type="button" className="hm-choice" aria-pressed={name === city} onClick={() => chooseCity(name)}>
              {name}
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={searchOpen} title="Search" from="top" sheetId="hm-search-sheet" onClose={closeSearch}>
        <form className="hm-sheet-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="hm-search-sheet-input">
            Search events
          </label>
          <input
            id="hm-search-sheet-input"
            name="q"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            value={query}
            autoComplete="off"
            data-autofocus=""
            onChange={(event) => {
              setQuery(event.target.value);
              setShowMore(false);
            }}
          />
        </form>
        <div className="hm-sheet-nav">
          {suggestions.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() => {
                setQuery(event.title);
                setShowMore(false);
                setSearchOpen(false);
              }}
            >
              {event.title}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
