import Link from "next/link";

import { EventList } from "@/components/discover/EventCard";
import { FilterRail } from "@/components/discover/FilterRail";
import { OfflineBanner } from "@/components/discover/OfflineBanner";
import { CATEGORIES, type CityId } from "@/lib/events/home";
import { discoverHref, filterSummary } from "@/lib/discover/query";
import type { DiscoverEvent, DiscoverQuery } from "@/lib/discover/types";

type Mode = "category" | "results" | "empty" | "offline" | "skeleton";

export function ListingScreen({
  mode,
  preview,
  query,
  events = [],
  title,
  subtitle,
  note,
}: {
  mode: Mode;
  preview: boolean;
  query?: DiscoverQuery;
  events?: DiscoverEvent[];
  title?: string;
  subtitle?: string;
  note?: string;
}) {
  const screen = mode === "category" ? "b11" : mode === "results" ? "sr1" : mode === "empty" ? "sr2" : mode === "offline" ? "nw1" : "sk1";
  const listing = query ?? {
    q: mode === "results" ? "afrobeats" : mode === "empty" ? "jazz brunch" : "",
    city: mode === "empty" ? "Takoradi" : "Accra",
    category: mode === "results" || mode === "category" ? "music" : "any",
    when: mode === "category" || mode === "empty" ? "weekend" : "any",
    date: "",
    price: "any" as const,
  };
  const summary = filterSummary(listing);
  const heading =
    title ??
    (mode === "category"
      ? `${CATEGORIES.find((item) => item.id === listing.category)?.name ?? "Events"} in ${listing.city}`
      : mode === "offline"
        ? `What's on in ${listing.city}`
        : mode === "results" || mode === "empty"
          ? `Results for “${listing.q}”`
          : "");

  return (
    <main className="dsc-page" data-preview={preview ? "true" : undefined} data-screen={screen} data-mode={mode}>
      {mode === "offline" ? <OfflineBanner forced /> : null}
      {mode === "offline" || mode === "skeleton" ? <Wordmark preview={preview} /> : null}
      <div className="ds-layout">
        {mode === "skeleton" ? (
          <Skeleton />
        ) : (
          <>
            <FilterRail query={listing} live={!preview} />
            <div className="ds-main">
              {mode === "category" ? <CategoryBar title={heading} subtitle={subtitle ?? ""} preview={preview} /> : null}
              {mode === "results" || mode === "empty" ? <PhoneSearch query={listing} preview={preview} /> : null}
              {mode === "results" || mode === "empty" || mode === "category" ? (
                <p className="ds-summary">
                  <PinIcon />
                  <span>{summary}</span>
                  {preview ? (
                    <span>Clear</span>
                  ) : (
                    <Link href={discoverHref({ ...listing, city: "any", when: "any", category: listing.q ? "any" : listing.category, price: "any", date: "" })}>
                      Clear
                    </Link>
                  )}
                </p>
              ) : null}
              {mode === "category" ? <PhoneChips query={listing} preview={preview} /> : null}
              {mode === "category" ? (
                <p className="ds-note">Sorted by date · Paid placements are labelled Featured · Prices include all fees.</p>
              ) : null}
              {mode === "results" ? (
                <p className="ds-count">
                  {events.length} {events.length === 1 ? "event" : "events"} · Prices include all fees
                </p>
              ) : null}
              {mode === "offline" ? (
                <>
                  <h1 className="ds-hero">
                    What&apos;s on in
                    <span>{listing.city}</span>
                  </h1>
                  <p className="ds-note">{note}</p>
                </>
              ) : null}
              {mode === "results" || mode === "empty" ? <h1 className="ds-results">{heading}</h1> : null}
              {mode === "empty" ? (
                <EmptyState query={listing} preview={preview} />
              ) : (
                <EventList events={events} poster={mode === "category" ? 72 : 64} freeBadge={mode === "category"} />
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function Wordmark({ preview }: { preview: boolean }) {
  return (
    <div className="ds-wordmark">
      <Link href={preview ? "/preview/g1/nw1" : "/"}>My Ticket</Link>
      <Link className="ds-icon" href={preview ? "/preview/g1/b10" : "/auth/sign-in"} aria-label="Account">
        <UserIcon />
      </Link>
    </div>
  );
}

function CategoryBar({ title, subtitle, preview }: { title: string; subtitle: string; preview: boolean }) {
  return (
    <div className="ds-catbar">
      <a className="ds-icon" href={preview ? "/" : "/"} aria-label="Back">
        <BackIcon />
      </a>
      <div>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <a className="ds-icon" href={preview ? "/preview/g1/sr1" : "/search"} aria-label="Search">
        <SearchIcon />
      </a>
    </div>
  );
}

function PhoneSearch({ query, preview }: { query: DiscoverQuery; preview: boolean }) {
  const clear = discoverHref({ ...query, q: "" });
  return (
    <form className="ds-search" role="search" action="/search" method="get">
      <SearchIcon />
      <label className="ds-sr" htmlFor="ds-q">
        Search events
      </label>
      <input id="ds-q" name="q" type="search" defaultValue={query.q} enterKeyHint="search" autoComplete="off" />
      {query.city !== "any" ? <input type="hidden" name="city" value={query.city.toLowerCase()} /> : null}
      {query.category !== "any" ? <input type="hidden" name="category" value={query.category} /> : null}
      {query.when !== "any" ? <input type="hidden" name="when" value={query.when} /> : null}
      {query.price !== "any" ? <input type="hidden" name="price" value={query.price} /> : null}
      {preview ? (
        <span className="ds-clear" aria-hidden="true">
          ×
        </span>
      ) : (
        <Link className="ds-clear" href={clear} aria-label="Clear search">
          ×
        </Link>
      )}
    </form>
  );
}

function PhoneChips({ query, preview }: { query: DiscoverQuery; preview: boolean }) {
  const active = [query.city !== "any", query.when !== "any", query.price !== "any"].filter(Boolean).length;
  const cityLabel = query.city === "any" ? "City" : query.city;
  const chips: { label: string; on: boolean; href: string; chevron?: boolean; sliders?: boolean }[] = [
    { label: `Filters · ${active}`, on: active > 0, href: discoverHref(query), sliders: true },
    {
      label: cityLabel,
      on: query.city !== "any",
      href: discoverHref({ ...query, city: query.city === "Accra" ? "any" : "Accra" }),
      chevron: true,
    },
    {
      label: "This weekend",
      on: query.when === "weekend",
      href: discoverHref({ ...query, when: query.when === "weekend" ? "any" : "weekend" }),
      chevron: true,
    },
    { label: "Free", on: query.price === "free", href: discoverHref({ ...query, price: query.price === "free" ? "any" : "free" }) },
    { label: "Paid", on: query.price === "paid", href: discoverHref({ ...query, price: query.price === "paid" ? "any" : "paid" }) },
  ];
  return (
    <div className="ds-chips">
      {chips.map((chip) =>
        preview ? (
          <span key={chip.label} className={chip.on ? "ds-chip is-on" : "ds-chip"}>
            {chip.sliders ? <SlidersIcon /> : null}
            {chip.label}
            {chip.chevron ? <ChevronIcon /> : null}
          </span>
        ) : (
          <Link key={chip.label} className={chip.on ? "ds-chip is-on" : "ds-chip"} href={chip.href}>
            {chip.sliders ? <SlidersIcon /> : null}
            {chip.label}
            {chip.chevron ? <ChevronIcon /> : null}
          </Link>
        ),
      )}
    </div>
  );
}

function EmptyState({ query, preview }: { query: DiscoverQuery; preview: boolean }) {
  const place = query.city === "any" ? "any city" : query.city;
  const when = query.when === "weekend" ? "this weekend" : query.when === "today" ? "today" : "";
  const tries: { label: string; href: string }[] = [
    ...(["Accra", "Kumasi", "Tema"] as CityId[]).map((city) => ({
      label: city,
      href: discoverHref({ ...query, city }),
    })),
    { label: "Any date", href: discoverHref({ ...query, when: "any" }) },
  ];
  return (
    <div className="ds-empty">
      <span className="ds-empty-icon" aria-hidden="true">
        <SearchIcon />
      </span>
      <h2>No events for &quot;{query.q}&quot;</h2>
      <p>
        Nothing in {place}
        {when ? ` ${when}` : ""}. Try another city or date.
      </p>
      <div className="ds-try">
        <p>TRY</p>
        <div>
          {tries.map((item) =>
            preview ? (
              <span key={item.label} className="ds-chip">
                {item.label}
              </span>
            ) : (
              <Link key={item.label} className="ds-chip" href={item.href}>
                {item.label}
              </Link>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="ds-skel" aria-busy="true" aria-live="polite">
      <p className="ds-sr">Loading events…</p>
      <span className="ds-skel-title" />
      <span className="ds-skel-line ds-skel-wide" />
      <span className="ds-skel-line ds-skel-mid" />
      <span className="ds-skel-field" />
      <span className="ds-skel-hero" />
      <span className="ds-skel-line ds-skel-wide" />
      <span className="ds-skel-line ds-skel-short" />
      <div className="ds-skel-row">
        <span />
        <span />
      </div>
      <div className="ds-skel-desk">
        <div className="ds-skel-rail">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="ds-skel-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="ds-skel-card">
              <span className="ds-skel-poster" />
              <span />
              <span />
              <span />
            </div>
          ))}
        </div>
      </div>
      <p className="ds-skel-caption">Loading events…</p>
    </div>
  );
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4v10M8 18v2M16 4v4M16 12v8" />
      <circle cx="8" cy="16" r="2" />
      <circle cx="16" cy="10" r="2" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 19a7 7 0 0 1 14 0" />
    </svg>
  );
}

export function categoryTitle(query: DiscoverQuery): string {
  const name = CATEGORIES.find((item) => item.id === query.category)?.name ?? "Events";
  const city = query.city === "any" ? "Ghana" : query.city;
  return `${name} in ${city}`;
}

