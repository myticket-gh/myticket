"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import {
  CATEGORIES,
  eventCountLabel,
  formatHomePrice,
  formatPickedDay,
  type CategoryId,
  type PriceBand,
  type WhenFilter,
} from "@/lib/events/home";

import { ChevronIcon, CloseIcon, FilterIcon } from "./icons";
import { Sheet } from "./Sheet";

const PRICE_OPTIONS: { id: PriceBand; label: string }[] = [
  { id: "any", label: "Any price" },
  { id: "free", label: "Free" },
  { id: "under-100", label: `Under ${formatHomePrice(10000)}` },
  { id: "100-to-500", label: `${formatHomePrice(10000)} to ${formatHomePrice(50000)}` },
  { id: "over-500", label: `Over ${formatHomePrice(50000)}` },
];

function whenLabel(when: WhenFilter): string {
  if (when.kind === "any") return "Any day";
  if (when.kind === "today") return "Today";
  if (when.kind === "tomorrow") return "Tomorrow";
  if (when.kind === "weekend") return "This weekend";
  return when.isoDate ? formatPickedDay(when.isoDate) : "";
}

function categoryLabel(category: CategoryId | "any"): string {
  if (category === "any") return "Any category";
  for (const item of CATEGORIES) {
    if (item.id === category) return item.name;
  }
  return "Any category";
}

function priceLabel(price: PriceBand): string {
  for (const option of PRICE_OPTIONS) {
    if (option.id === price) return option.label;
  }
  return "Any price";
}

export function FilterBar({
  when,
  category,
  price,
  query,
  count,
  onWhen,
  onCategory,
  onPrice,
  onClearQuery,
  onClear,
}: {
  when: WhenFilter;
  category: CategoryId | "any";
  price: PriceBand;
  query: string;
  count: number;
  onWhen: (when: WhenFilter) => void;
  onCategory: (category: CategoryId | "any") => void;
  onPrice: (price: PriceBand) => void;
  onClearQuery: () => void;
  onClear: () => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [popover, setPopover] = useState<"when" | "category" | "price" | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const whenButton = useRef<HTMLButtonElement>(null);
  const categoryButton = useRef<HTMLButtonElement>(null);
  const priceButton = useRef<HTMLButtonElement>(null);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const dateId = useId();
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  useEffect(() => {
    setPortalHost(document.querySelector<HTMLElement>(".hm-root"));
  }, []);
  const active = when.kind !== "any" || category !== "any" || price !== "any" || query.trim() !== "";

  useEffect(() => {
    if (!popover) return;
    const panel = bar.current?.querySelector<HTMLElement>(`[data-pop="${popover}"]`);
    panel?.querySelector<HTMLElement>("input, button")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      const current = popover;
      setPopover(null);
      const button = current === "when" ? whenButton : current === "category" ? categoryButton : priceButton;
      button.current?.focus();
    }
    function onPointer(event: PointerEvent) {
      if (!bar.current?.contains(event.target as Node)) setPopover(null);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [popover]);

  function toggle(next: "when" | "category" | "price") {
    setPopover((current) => (current === next ? null : next));
  }

  return (
    <div className="hm-filters" ref={bar}>
      <div className="hm-filter-row">
        <button
          type="button"
          className="hm-filter-btn"
          ref={filtersButton}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          aria-controls="hm-filter-sheet"
          onClick={() => setSheetOpen(true)}
        >
          <FilterIcon />
          Filters
          {active ? <span className="hm-filter-count">On</span> : null}
        </button>
        <div className="hm-pills">
          <FilterPill
            label="When"
            value={when.kind === "any" ? "Any day" : whenLabel(when)}
            pressed={popover === "when"}
            on={when.kind !== "any"}
            buttonRef={whenButton}
            onClick={() => toggle("when")}
          />
          <FilterPill
            label="Category"
            value={category === "any" ? "" : categoryLabel(category)}
            pressed={popover === "category"}
            on={category !== "any"}
            buttonRef={categoryButton}
            onClick={() => toggle("category")}
          />
          <FilterPill
            label="Price"
            value={price === "any" ? "" : priceLabel(price)}
            pressed={popover === "price"}
            on={price !== "any"}
            buttonRef={priceButton}
            onClick={() => toggle("price")}
          />
        </div>
        <p className="hm-live-count" aria-live="polite">
          {eventCountLabel(count)}
        </p>
      </div>
      {popover === "when" ? (
        <div className="hm-pop" data-pop="when" role="group" aria-label="When">
          <WhenChoices name="hm-when-pop" when={when} dateId={`${dateId}-pop`} onWhen={onWhen} />
        </div>
      ) : null}
      {popover === "category" ? (
        <div className="hm-pop hm-pop-wide" data-pop="category" role="group" aria-label="Category">
          <div className="hm-choice-grid">
            <CategoryChoices name="hm-cat-pop" category={category} onCategory={onCategory} />
          </div>
        </div>
      ) : null}
      {popover === "price" ? (
        <div className="hm-pop" data-pop="price" role="group" aria-label="Price">
          <PriceChoices name="hm-price-pop" price={price} onPrice={onPrice} />
        </div>
      ) : null}
      {active ? (
        <div className="hm-chips">
          {when.kind !== "any" ? (
            <button type="button" className="hm-chip" aria-label={`Remove ${whenLabel(when) || "date"} filter`} onClick={() => onWhen({ kind: "any" })}>
              {whenLabel(when) || "Date"}
              <CloseIcon />
            </button>
          ) : null}
          {category !== "any" ? (
            <button type="button" className="hm-chip" aria-label={`Remove ${categoryLabel(category)} filter`} onClick={() => onCategory("any")}>
              {categoryLabel(category)}
              <CloseIcon />
            </button>
          ) : null}
          {price !== "any" ? (
            <button type="button" className="hm-chip" aria-label={`Remove ${priceLabel(price)} filter`} onClick={() => onPrice("any")}>
              {priceLabel(price)}
              <CloseIcon />
            </button>
          ) : null}
          {query.trim() ? (
            <button type="button" className="hm-chip" aria-label={`Remove ${query.trim()} filter`} onClick={onClearQuery}>
              {query.trim()}
              <CloseIcon />
            </button>
          ) : null}
          <button type="button" className="hm-clear" onClick={onClear}>
            Clear all
          </button>
        </div>
      ) : null}
      {portalHost
        ? createPortal(
            <Sheet open={sheetOpen} title="Filters" from="bottom" sheetId="hm-filter-sheet" onClose={closeSheet}>
              <div className="hm-sheet-body">
                <h3>When</h3>
                <div className="hm-choice-wrap">
                  <WhenChoices name="hm-when-sheet" when={when} dateId={`${dateId}-sheet`} onWhen={onWhen} />
                </div>
                <h3>Category</h3>
                <div className="hm-choice-wrap">
                  <CategoryChoices name="hm-cat-sheet" category={category} onCategory={onCategory} />
                </div>
                <h3>Price</h3>
                <div className="hm-choice-wrap">
                  <PriceChoices name="hm-price-sheet" price={price} onPrice={onPrice} />
                </div>
              </div>
              <div className="hm-sheet-foot">
                <button type="button" className="hm-clear" onClick={onClear}>
                  Clear all
                </button>
                <button type="button" className="hm-btn" onClick={() => setSheetOpen(false)}>
                  Show {eventCountLabel(count)}
                </button>
              </div>
            </Sheet>,
            portalHost,
          )
        : null}
    </div>
  );
}

function FilterPill({
  label,
  value,
  pressed,
  on,
  buttonRef,
  onClick,
}: {
  label: string;
  value: string;
  pressed: boolean;
  on: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
}) {
  return (
    <button type="button" className={on ? "hm-pill hm-pill-on" : "hm-pill"} ref={buttonRef} aria-expanded={pressed} aria-haspopup="true" onClick={onClick}>
      {label}
      {value ? <span className="hm-pill-value">{value}</span> : null}
      <ChevronIcon />
    </button>
  );
}

function WhenChoices({
  name,
  when,
  dateId,
  onWhen,
}: {
  name: string;
  when: WhenFilter;
  dateId: string;
  onWhen: (when: WhenFilter) => void;
}) {
  const options: { kind: "any" | "today" | "tomorrow" | "weekend"; label: string }[] = [
    { kind: "any", label: "Any day" },
    { kind: "today", label: "Today" },
    { kind: "tomorrow", label: "Tomorrow" },
    { kind: "weekend", label: "This weekend" },
  ];
  const dateFace = when.kind === "date" && when.isoDate ? formatPickedDay(when.isoDate) || "Choose a day" : "Choose a day";
  return (
    <>
      {options.map((option) => (
        <label key={option.kind} className="hm-choice">
          <input type="radio" name={name} checked={when.kind === option.kind} onChange={() => onWhen({ kind: option.kind })} />
          <span>{option.label}</span>
        </label>
      ))}
      <label className="hm-choice">
        <input type="radio" name={name} checked={when.kind === "date"} onChange={() => onWhen({ kind: "date", isoDate: when.kind === "date" ? when.isoDate : "" })} />
        <span>Pick a date</span>
      </label>
      {when.kind === "date" ? (
        <span className="hm-date-field">
          <span className={dateFace === "Choose a day" ? "hm-date-face hm-date-empty" : "hm-date-face"} aria-hidden="true">
            {dateFace}
          </span>
          <input
            id={dateId}
            className="hm-date"
            type="date"
            lang="en-GB"
            aria-label={`Pick a date, ${dateFace}`}
            value={when.isoDate}
            onChange={(event) => onWhen({ kind: "date", isoDate: event.target.value })}
          />
        </span>
      ) : null}
    </>
  );
}

function CategoryChoices({
  name,
  category,
  onCategory,
}: {
  name: string;
  category: CategoryId | "any";
  onCategory: (category: CategoryId | "any") => void;
}) {
  return (
    <>
      <label className="hm-choice">
        <input type="radio" name={name} checked={category === "any"} onChange={() => onCategory("any")} />
        <span>Any category</span>
      </label>
      {CATEGORIES.map((item) => (
        <label key={item.id} className="hm-choice">
          <input type="radio" name={name} checked={category === item.id} onChange={() => onCategory(item.id)} />
          <span>{item.name}</span>
        </label>
      ))}
    </>
  );
}

function PriceChoices({
  name,
  price,
  onPrice,
}: {
  name: string;
  price: PriceBand;
  onPrice: (price: PriceBand) => void;
}) {
  return (
    <>
      {PRICE_OPTIONS.map((option) => (
        <label key={option.id} className="hm-choice">
          <input type="radio" name={name} checked={price === option.id} onChange={() => onPrice(option.id)} />
          <span>{option.label}</span>
        </label>
      ))}
    </>
  );
}
