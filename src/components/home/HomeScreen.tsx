"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import {
  CITIES,
  displayedLists,
  eventCountLabel,
  listCount,
  projectHome,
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

export function HomeScreen({ home, signedIn }: { home: HomeModel; signedIn: boolean }) {
  const [city, setCity] = useState<CityId>(home.city);
  const [when, setWhen] = useState<WhenFilter>({ kind: "any" });
  const [category, setCategory] = useState<CategoryId | "any">("any");
  const [price, setPrice] = useState<PriceBand>("any");
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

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
  const count = listCount(lists.weekend, lists.comingUp);
  const filtered =
    when.kind !== "any" || category !== "any" || price !== "any" || query.trim() !== "";
  const nothingListed = lists.featured.length === 0 && count === 0;
  const visibleDays = showMore ? lists.comingUp : lists.comingUp.slice(0, 3);
  const suggestions = home.events.filter((event) => event.city === city).slice(0, 6);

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
    <div className="hm-root">
      <p className="hm-strip">Example events. Not real.</p>
      <SiteHeader
        signedIn={signedIn}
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
        <FeaturedRow events={lists.featured} />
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
          <h2 id="hm-weekend-heading">This weekend</h2>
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
              <p>{nothingListed && !filtered ? `No example events in ${city}.` : "Nothing this weekend."}</p>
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
                <button
                  type="button"
                  className="hm-cat"
                  aria-pressed={category === item.id}
                  onClick={() => {
                    setCategory(item.id);
                    setShowMore(false);
                  }}
                >
                  <span className="hm-cat-icon">
                    <CategoryIcon id={item.id} />
                  </span>
                  <span className="hm-cat-text">
                    <span className="hm-cat-name">{item.name}</span>
                    <span className="hm-meta">
                      {eventCountLabel(item.count)} · {weekCountLabel(item.thisWeek)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {lists.comingUp.length > 0 ? (
          <section className="hm-sec hm-wrap" aria-labelledby="hm-coming-heading">
            <h2 id="hm-coming-heading">Coming up</h2>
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
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="hm-menu-sheet" onClose={closeMenu}>
        <nav className="hm-sheet-nav" aria-label="Menu">
          {signedIn ? <span className="hm-plain">Your ticket</span> : <Link href="/auth/sign-in">Sign in</Link>}
          <a href="#sell" onClick={closeMenu}>
            Sell tickets
          </a>
          <Link href="/organizer">For organisers</Link>
          <Link href="/find">Find my tickets</Link>
          <span className="hm-plain">Explore</span>
          <span className="hm-plain">Help</span>
        </nav>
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
        <form className="hm-sheet-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="hm-sr" htmlFor="hm-search-sheet-input">
            Search events
          </label>
          <input
            id="hm-search-sheet-input"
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
        <p className="hm-sheet-note">Example events</p>
        <div className="hm-sheet-nav">
          {(query.trim() ? suggestions.filter((event) => matchesTitle(event, query)) : suggestions).map((event) => (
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

function matchesTitle(event: HomeEvent, query: string): boolean {
  return `${event.title} ${event.venue}`.toLowerCase().includes(query.trim().toLowerCase());
}
