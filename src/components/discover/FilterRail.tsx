import Link from "next/link";

import { CITIES, type CategoryId } from "@/lib/events/home";
import { discoverHref } from "@/lib/discover/query";
import type { DiscoverQuery } from "@/lib/discover/types";

const TYPES: { id: CategoryId; label: string }[] = [
  { id: "music", label: "Music" },
  { id: "nightlife", label: "Party" },
  { id: "church", label: "Church" },
  { id: "talk", label: "Conference" },
  { id: "comedy", label: "Comedy" },
  { id: "sport", label: "Sports" },
];

const WHEN: { id: DiscoverQuery["when"]; label: string }[] = [
  { id: "any", label: "Any date" },
  { id: "today", label: "Today" },
  { id: "weekend", label: "This weekend" },
  { id: "next30", label: "Next 30 days" },
  { id: "date", label: "Pick dates" },
];

function withQuery(query: DiscoverQuery, patch: Partial<DiscoverQuery>): string {
  return discoverHref({ ...query, ...patch });
}

export function FilterRail({ query, live }: { query: DiscoverQuery; live: boolean }) {
  const clear: DiscoverQuery = {
    ...query,
    city: "any",
    when: "any",
    date: "",
    price: "any",
    category: query.q ? "any" : query.category,
  };

  return (
    <aside className="ds-rail" aria-label="Filters">
      <div className="ds-rail-head">
        <h2>Filters</h2>
        {live ? <Link href={discoverHref(clear)}>Clear all</Link> : <span>Clear all</span>}
      </div>
      <p className="ds-rail-label">City</p>
      <div className="ds-rail-chips">
        {CITIES.map((city) => (
          <FilterChoice
            key={city}
            live={live}
            href={withQuery(query, { city: query.city === city ? "any" : city })}
            on={query.city === city}
            label={city}
          />
        ))}
      </div>
      <p className="ds-rail-label">When</p>
      <div className="ds-rail-when">
        {WHEN.map((item) => (
          <FilterChoice
            key={item.id}
            live={live}
            href={withQuery(query, { when: item.id })}
            on={query.when === item.id}
            label={item.label}
            radio
          />
        ))}
      </div>
      <p className="ds-rail-label">Price</p>
      <div className="ds-rail-chips">
        <FilterChoice live={live} href={withQuery(query, { price: "any" })} on={query.price === "any"} label="Any price" />
        <FilterChoice live={live} href={withQuery(query, { price: "free" })} on={query.price === "free"} label="Free" />
        <FilterChoice
          live={live}
          href={withQuery(query, { price: "under-100" })}
          on={query.price === "under-100"}
          label="Under GH¢ 100.00"
        />
      </div>
      <p className="ds-rail-label">Type of event</p>
      <div className="ds-rail-chips">
        {TYPES.map((item) => (
          <FilterChoice
            key={item.id}
            live={live}
            href={withQuery(query, { category: query.category === item.id ? "any" : item.id })}
            on={query.category === item.id}
            label={item.label}
          />
        ))}
      </div>
      <p className="ds-rail-note">Prices include all fees. Paid placements are labelled Featured.</p>
    </aside>
  );
}

function FilterChoice({
  live,
  href,
  on,
  label,
  radio = false,
}: {
  live: boolean;
  href: string;
  on: boolean;
  label: string;
  radio?: boolean;
}) {
  const className = radio ? `ds-radio${on ? " is-on" : ""}` : `ds-chip${on ? " is-on" : ""}`;
  if (!live) {
    return (
      <span className={className} aria-pressed={on}>
        {label}
      </span>
    );
  }
  return (
    <Link className={className} href={href} aria-current={on ? "true" : undefined}>
      {label}
    </Link>
  );
}
