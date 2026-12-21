import { CATEGORIES, isThisWeekend, loadExampleEvents, type CategoryId, type CityId, type HomeEvent } from "@/lib/events/home";
import { allInPesewas, dayKey, discoverPriceLabel, discoverWhenLabel } from "@/lib/discover/format";
import type { DiscoverEvent, DiscoverQuery, HostProfile } from "@/lib/discover/types";
import { KASA_HOST } from "@/lib/discover/sample";

/** Hosts already published on the fixed set. No other organiser is invented. */
const HOST_BY_ID: Record<string, string> = {
  "example-highlife": "Accra Collective",
  "example-listening": "Accra Collective",
};

/** example-highlife already stores the buyer total, so it is not quoted again. */
const ALREADY_ALL_IN = new Set(["example-highlife"]);

function categoryName(id: CategoryId): string {
  return CATEGORIES.find((item) => item.id === id)?.name ?? id;
}

function listedPrice(event: HomeEvent): number {
  if (event.pricePesewas <= 0) return 0;
  if (ALREADY_ALL_IN.has(event.id)) return event.pricePesewas;
  return allInPesewas(event.pricePesewas);
}

export function fromHomeEvent(event: HomeEvent): DiscoverEvent {
  const pricePesewas = listedPrice(event);
  return {
    id: event.id,
    title: event.title,
    venue: event.venue,
    city: event.city,
    category: event.category,
    categoryName: categoryName(event.category),
    host: HOST_BY_ID[event.id] ?? "",
    whenLabel: discoverWhenLabel(event.startsAt),
    priceLabel: discoverPriceLabel(pricePesewas, event.fromPrice && pricePesewas > 0),
    pricePesewas,
    featured: event.featured,
    soldOut: false,
    href: event.href ?? "/",
    startsAt: event.startsAt,
    posterSrc: event.poster,
    art: null,
  };
}

export function listingCatalog(now: Date): DiscoverEvent[] {
  return loadExampleEvents(now).map(fromHomeEvent);
}

function tokens(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** Every word must appear in the title, venue, host, or category. */
export function matchesDiscoverQuery(event: DiscoverEvent, query: string): boolean {
  const words = tokens(query);
  if (words.length === 0) return true;
  const haystack = `${event.title} ${event.venue} ${event.host} ${event.categoryName} ${event.category}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

function matchesWhen(event: DiscoverEvent, query: DiscoverQuery, now: Date): boolean {
  if (query.when === "any") return true;
  if (query.when === "today") return dayKey(event.startsAt) === dayKey(now.toISOString());
  if (query.when === "weekend") return isThisWeekend(event.startsAt, now);
  if (query.when === "next30") {
    const start = new Date(event.startsAt).getTime();
    const end = now.getTime() + 30 * 24 * 60 * 60 * 1000;
    return start >= now.getTime() && start <= end;
  }
  if (query.when === "date") {
    if (!query.date) return true;
    return dayKey(event.startsAt) === query.date;
  }
  const unreachable: never = query.when;
  return unreachable;
}

function matchesPrice(event: DiscoverEvent, price: DiscoverQuery["price"]): boolean {
  if (price === "any") return true;
  if (price === "free") return event.pricePesewas <= 0;
  if (price === "paid") return event.pricePesewas > 0;
  if (price === "under-100") return event.pricePesewas > 0 && event.pricePesewas < 10000;
  const unreachable: never = price;
  return unreachable;
}

export function filterDiscover(events: DiscoverEvent[], query: DiscoverQuery, now: Date): DiscoverEvent[] {
  return events
    .filter((event) => {
      if (query.city !== "any" && event.city !== query.city) return false;
      if (query.category !== "any" && event.category !== query.category) return false;
      if (!matchesWhen(event, query, now)) return false;
      if (!matchesPrice(event, query.price)) return false;
      return matchesDiscoverQuery(event, query.q);
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function hostSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function hostProfile(slug: string, now: Date): HostProfile | null {
  if (slug === KASA_HOST.slug) return KASA_HOST;
  const events = listingCatalog(now).filter((event) => hostSlug(event.host) === slug);
  if (events.length === 0) return null;
  const name = events[0]?.host ?? slug;
  return {
    slug,
    name,
    initial: name.slice(0, 1).toUpperCase(),
    place: String(events[0]?.city ?? "Accra"),
    since: "2024",
    bio: `${name} hosts events on My Ticket.`,
    verified: true,
    handle: `@${slug.replace(/-/g, ".")}`,
    upcoming: events,
    past: [],
  };
}

export function cityLabel(city: CityId | "any"): string {
  return city === "any" ? "Any city" : city;
}
