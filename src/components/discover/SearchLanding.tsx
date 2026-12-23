import Link from "next/link";

import { CATEGORIES, CITIES, type CityId } from "@/lib/events/home";

export function SearchLanding({ city = "Accra" }: { city?: CityId }) {
  return (
    <main className="hm-search-land hm-wrap">
      <h1>Search events</h1>
      <p className="hm-search-land-lead">Find concerts, parties, church programmes and more across Ghana.</p>
      <form className="hm-search-land-form" role="search" action="/search" method="get">
        <label className="hm-sr" htmlFor="search-land-q">
          Search events
        </label>
        <input
          id="search-land-q"
          name="q"
          type="search"
          enterKeyHint="search"
          placeholder="Search events, artists, venues"
          autoComplete="off"
          autoFocus
        />
        <button type="submit" className="hm-btn">
          Search
        </button>
      </form>
      <section aria-labelledby="search-land-cats">
        <h2 id="search-land-cats">Popular categories</h2>
        <ul className="hm-search-land-chips">
          {CATEGORIES.map((item) => (
            <li key={item.id}>
              <Link className="hm-pill" href={`/category/${item.id}`}>
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="search-land-cities">
        <h2 id="search-land-cities">Cities</h2>
        <ul className="hm-search-land-chips">
          {CITIES.map((name) => (
            <li key={name}>
              <Link className={name === city ? "hm-pill hm-pill-on" : "hm-pill"} href={`/search?city=${encodeURIComponent(name)}&when=weekend`}>
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="search-land-when">
        <h2 id="search-land-when">When</h2>
        <ul className="hm-search-land-chips">
          <li>
            <Link className="hm-pill" href="/search?when=today">
              Today
            </Link>
          </li>
          <li>
            <Link className="hm-pill" href="/search?when=weekend">
              This weekend
            </Link>
          </li>
          <li>
            <Link className="hm-pill" href="/search?when=next30">
              Next 30 days
            </Link>
          </li>
          <li>
            <Link className="hm-pill" href="/search?price=free">
              Free
            </Link>
          </li>
        </ul>
      </section>
    </main>
  );
}
