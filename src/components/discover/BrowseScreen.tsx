import Link from "next/link";

import { BrowseEventList } from "@/components/discover/BrowseEventCard";
import { BrowseFilters } from "@/components/discover/BrowseFilters";
import {
  browseHref,
  type BrowsePath,
  type BrowseQuery,
} from "@/components/discover/browse-query";
import type { DiscoverEvent } from "@/lib/discover/types";

export function BrowseScreen({
  title,
  query,
  events,
  path,
  lockCategory = false,
  showCategory = true,
  showSearch = false,
  showSort = false,
  skeleton = false,
}: {
  title: string;
  query: BrowseQuery;
  events: DiscoverEvent[];
  path: BrowsePath;
  lockCategory?: boolean;
  showCategory?: boolean;
  showSearch?: boolean;
  showSort?: boolean;
  skeleton?: boolean;
}) {
  const countLabel = `${events.length} ${events.length === 1 ? "event" : "events"}`;

  return (
    <main className="br-page" data-browse={skeleton ? "skeleton" : "ready"}>
      <header className="br-head">
        <div className="br-head-copy">
          <h1>{title}</h1>
          {skeleton ? <p className="br-sr">Loading events</p> : <p>{countLabel}</p>}
        </div>
        {showSort && !skeleton ? <SortToggle path={path} query={query} lockCategory={lockCategory} /> : null}
        {lockCategory && !skeleton ? (
          <BrowseFilters path={path} query={query} lockCategory showCategory={false} />
        ) : null}
      </header>

      {showSearch && !skeleton ? (
        <form className="br-search" role="search" action="/search" method="get">
          <label className="br-sr" htmlFor="ds-q">
            Search events
          </label>
          <input
            id="ds-q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Search events"
            enterKeyHint="search"
            autoComplete="off"
          />
          {query.city !== "any" ? <input type="hidden" name="city" value={query.city.toLowerCase()} /> : null}
          {query.category !== "any" ? <input type="hidden" name="category" value={query.category} /> : null}
          {query.when !== "any" ? <input type="hidden" name="when" value={query.when} /> : null}
          {query.date ? <input type="hidden" name="date" value={query.date} /> : null}
          {query.price !== "any" ? <input type="hidden" name="price" value={query.price} /> : null}
          {query.sort !== "date" ? <input type="hidden" name="sort" value={query.sort} /> : null}
        </form>
      ) : null}

      {skeleton ? (
        <BrowseSkeleton />
      ) : (
        <>
          {lockCategory ? null : (
            <BrowseFilters path={path} query={query} lockCategory={lockCategory} showCategory={showCategory} />
          )}
          {events.length === 0 ? (
            <div className="br-empty">
              <h2>No events match these filters</h2>
              <p>Try another date, city, or price.</p>
              <Link className="br-pill" href={browseHref(path, clearAll(query, lockCategory), { lockCategory })}>
                Clear filters
              </Link>
            </div>
          ) : (
            <BrowseEventList events={events} />
          )}
        </>
      )}
    </main>
  );
}

function SortToggle({
  path,
  query,
  lockCategory,
}: {
  path: BrowsePath;
  query: BrowseQuery;
  lockCategory: boolean;
}) {
  return (
    <div className="br-sort" role="group" aria-label="Sort events">
      <Link
        className={query.sort === "date" ? "br-pill is-on" : "br-pill"}
        href={browseHref(path, { ...query, sort: "date" }, { lockCategory })}
        aria-current={query.sort === "date" ? "true" : undefined}
      >
        Date
      </Link>
      <Link
        className={query.sort === "popular" ? "br-pill is-on" : "br-pill"}
        href={browseHref(path, { ...query, sort: "popular" }, { lockCategory })}
        aria-current={query.sort === "popular" ? "true" : undefined}
      >
        Popular
      </Link>
    </div>
  );
}

function BrowseSkeleton() {
  return (
    <div className="br-skel" aria-busy="true" aria-live="polite">
      <p className="br-sr">Loading events…</p>
      <div className="br-skel-row">
        <span />
        <span />
        <span />
      </div>
      <ul className="br-list">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="br-skel-card">
            <span className="br-skel-thumb" />
            <span className="br-skel-copy">
              <span />
              <span />
              <span />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function clearAll(query: BrowseQuery, lockCategory: boolean): BrowseQuery {
  return {
    ...query,
    city: "any",
    when: "any",
    date: "",
    price: "any",
    category: lockCategory ? query.category : "any",
    sort: "date",
  };
}

export function emptyBrowseQuery(): BrowseQuery {
  return {
    q: "",
    city: "any",
    category: "any",
    when: "any",
    date: "",
    price: "any",
    sort: "date",
  };
}
