"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import {
  BROWSE_CATEGORIES,
  BROWSE_CITIES,
  browseCategoryLabel,
  browseCityLabel,
  browseHref,
  browsePriceLabel,
  browseWhenLabel,
  filtersAreActive,
  type BrowsePath,
  type BrowseQuery,
} from "@/components/discover/browse-query";

const WHEN: { id: BrowseQuery["when"]; label: string }[] = [
  { id: "any", label: "Any date" },
  { id: "today", label: "Today" },
  { id: "weekend", label: "This weekend" },
  { id: "next30", label: "Next 30 days" },
];

const PRICE: { id: BrowseQuery["price"]; label: string }[] = [
  { id: "any", label: "Any price" },
  { id: "free", label: "Free" },
  { id: "paid", label: "Paid" },
  { id: "under-100", label: "Under GH¢ 100" },
];

type FilterKey = "when" | "price" | "city" | "category";

export function BrowseFilters({
  path,
  query,
  lockCategory = false,
  showCategory = true,
}: {
  path: BrowsePath;
  query: BrowseQuery;
  lockCategory?: boolean;
  showCategory?: boolean;
}) {
  const router = useRouter();
  const sheetTitleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(query);
  const [openPill, setOpenPill] = useState<FilterKey | null>(null);
  const [desktopFilters, setDesktopFilters] = useState(false);
  const active = filtersAreActive(query, { ignoreCategory: lockCategory || !showCategory });
  const href = (next: BrowseQuery) => browseHref(path, next, { lockCategory });

  useEffect(() => {
    setDraft(query);
  }, [query]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => setDesktopFilters(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!openPill) return;

    function closeAndRestore() {
      setOpenPill(null);
      window.setTimeout(() => {
        triggerRef.current?.focus();
      }, 0);
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAndRestore();
    }

    function onPointerDown(event: PointerEvent) {
      const root = rootRef.current;
      if (root && event.target instanceof Node && root.contains(event.target)) return;
      closeAndRestore();
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openPill]);

  function apply(next: BrowseQuery) {
    setOpenPill(null);
    router.push(href(next));
  }

  function togglePill(key: FilterKey, trigger: HTMLButtonElement) {
    triggerRef.current = trigger;
    setOpenPill((current) => (current === key ? null : key));
  }

  const pills: { key: FilterKey; label: string; on: boolean }[] = [
    { key: "when", label: query.when === "any" ? "Date" : browseWhenLabel(query.when), on: query.when !== "any" },
    { key: "city", label: browseCityLabel(query.city), on: query.city !== "any" },
  ];
  if (!lockCategory) {
    pills.splice(1, 0, { key: "price", label: browsePriceLabel(query.price), on: query.price !== "any" });
  }
  if (showCategory && !lockCategory) {
    pills.push({ key: "category", label: browseCategoryLabel(query.category), on: query.category !== "any" });
  }

  return (
    <div className="br-filters" ref={rootRef}>
      <div className="br-filters-desktop" role="toolbar" aria-label="Filters">
        {pills.map((pill) => (
          <div key={pill.key} className="br-pill-wrap">
            <button
              type="button"
              className={pill.on ? "br-pill is-on" : "br-pill"}
              aria-expanded={openPill === pill.key}
              aria-haspopup="listbox"
              onClick={(event) => togglePill(pill.key, event.currentTarget)}
            >
              {pill.label}
            </button>
            {desktopFilters && openPill === pill.key ? (
              <FilterMenu
                filter={pill.key}
                query={query}
                lockCategory={lockCategory}
                onPick={(next) => apply(next)}
              />
            ) : null}
          </div>
        ))}
        {active ? (
          <Link className="br-clear" href={href(clearQuery(query, lockCategory))}>
            Clear
          </Link>
        ) : null}
      </div>

      <div className="br-filters-mobile">
        {lockCategory || !showCategory ? (
          <div className="br-quick" role="toolbar" aria-label="Date and city">
            {pills
              .filter((pill) => pill.key === "when" || pill.key === "city")
              .map((pill) => (
                <div key={pill.key} className="br-pill-wrap">
                  <button
                    type="button"
                    className={pill.on ? "br-pill is-on" : "br-pill"}
                    aria-expanded={openPill === pill.key}
                    aria-haspopup="listbox"
                    onClick={(event) => togglePill(pill.key, event.currentTarget)}
                  >
                    {pill.key === "when" ? (query.when === "any" ? "Date" : pill.label) : pill.label}
                  </button>
                  {!desktopFilters && openPill === pill.key ? (
                    <FilterMenu
                      filter={pill.key}
                      query={query}
                      lockCategory={lockCategory}
                      onPick={(next) => apply(next)}
                    />
                  ) : null}
                </div>
              ))}
          </div>
        ) : (
          <button type="button" className={active ? "br-pill is-on" : "br-pill"} onClick={() => setSheetOpen(true)}>
            Filters{active ? " · On" : ""}
          </button>
        )}
      </div>

      <Sheet open={sheetOpen} title="Filters" from="bottom" sheetId={sheetTitleId} onClose={() => setSheetOpen(false)}>
        <div className="br-sheet">
          <div className="br-sheet-scroll">
            <FilterSection title="When">
              {WHEN.map((item) => (
                <Chip
                  key={item.id}
                  label={item.label}
                  on={draft.when === item.id}
                  onClick={() => setDraft({ ...draft, when: item.id })}
                />
              ))}
            </FilterSection>
            <FilterSection title="Price">
              {PRICE.map((item) => (
                <Chip
                  key={item.id}
                  label={item.label}
                  on={draft.price === item.id}
                  onClick={() => setDraft({ ...draft, price: item.id })}
                />
              ))}
            </FilterSection>
            <FilterSection title="City">
              <Chip label="Any city" on={draft.city === "any"} onClick={() => setDraft({ ...draft, city: "any" })} />
              {BROWSE_CITIES.map((city) => (
                <Chip key={city} label={city} on={draft.city === city} onClick={() => setDraft({ ...draft, city })} />
              ))}
            </FilterSection>
            {showCategory && !lockCategory ? (
              <FilterSection title="Category">
                <Chip
                  label="Any category"
                  on={draft.category === "any"}
                  onClick={() => setDraft({ ...draft, category: "any" })}
                />
                {BROWSE_CATEGORIES.map((item) => (
                  <Chip
                    key={item.id}
                    label={item.name}
                    on={draft.category === item.id}
                    onClick={() => setDraft({ ...draft, category: item.id })}
                  />
                ))}
              </FilterSection>
            ) : null}
          </div>
          <div className="br-sheet-foot">
            <button
              type="button"
              className="hm-clear"
              onClick={() => setDraft(clearQuery(draft, lockCategory))}
            >
              Clear all
            </button>
            <button
              type="button"
              className="br-show hm-btn hm-filter-show"
              onClick={() => {
                setSheetOpen(false);
                router.push(href(draft));
              }}
            >
              Show results
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function clearQuery(query: BrowseQuery, lockCategory: boolean): BrowseQuery {
  return {
    ...query,
    city: "any",
    when: "any",
    date: "",
    price: "any",
    category: lockCategory ? query.category : "any",
  };
}

function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="br-sheet-section">
      <h3>{title}</h3>
      <div className="br-sheet-chips">{children}</div>
    </section>
  );
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={on ? "br-chip is-on" : "br-chip"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
}

function FilterMenu({
  filter,
  query,
  lockCategory,
  onPick,
}: {
  filter: FilterKey;
  query: BrowseQuery;
  lockCategory: boolean;
  onPick: (next: BrowseQuery) => void;
}) {
  if (filter === "when") {
    return (
      <div className="br-menu" role="listbox" aria-label="When">
        {WHEN.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={query.when === item.id}
            onClick={() => onPick({ ...query, when: item.id })}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }
  if (filter === "price") {
    return (
      <div className="br-menu" role="listbox" aria-label="Price">
        {PRICE.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={query.price === item.id}
            onClick={() => onPick({ ...query, price: item.id })}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }
  if (filter === "city") {
    return (
      <div className="br-menu" role="listbox" aria-label="City">
        <button type="button" role="option" aria-selected={query.city === "any"} onClick={() => onPick({ ...query, city: "any" })}>
          Any city
        </button>
        {BROWSE_CITIES.map((city) => (
          <button
            key={city}
            type="button"
            role="option"
            aria-selected={query.city === city}
            onClick={() => onPick({ ...query, city })}
          >
            {city}
          </button>
        ))}
      </div>
    );
  }
  if (filter === "category") {
    if (lockCategory) return null;
    return (
      <div className="br-menu" role="listbox" aria-label="Category">
        <button
          type="button"
          role="option"
          aria-selected={query.category === "any"}
          onClick={() => onPick({ ...query, category: "any" })}
        >
          Any category
        </button>
        {BROWSE_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={query.category === item.id}
            onClick={() => onPick({ ...query, category: item.id })}
          >
            {item.name}
          </button>
        ))}
      </div>
    );
  }
  const unreachable: never = filter;
  return unreachable;
}
