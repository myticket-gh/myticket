import { CATEGORIES, CITIES, type CategoryId, type CityId } from "@/lib/events/home";
import type { DiscoverPrice, DiscoverQuery, DiscoverWhen } from "@/lib/discover/types";

type Raw = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

function cityOf(value: string): CityId | "any" {
  const found = CITIES.find((city) => city.toLowerCase() === value.toLowerCase());
  return found ?? "any";
}

function categoryOf(value: string): CategoryId | "any" {
  const found = CATEGORIES.find((item) => item.id === value || item.name.toLowerCase() === value.toLowerCase());
  return found?.id ?? "any";
}

function whenOf(value: string): DiscoverWhen {
  if (value === "today" || value === "weekend" || value === "next30" || value === "date") return value;
  return "any";
}

function priceOf(value: string): DiscoverPrice {
  if (value === "free" || value === "paid" || value === "under-100") return value;
  return "any";
}

/** Listing pages open when the URL names a query, a category, or a narrowing filter. */
export function isDiscoverListing(params: Raw): boolean {
  return Boolean(first(params.q) || first(params.category) || first(params.when) || first(params.price));
}

export function parseDiscoverQuery(params: Raw, defaultCity: CityId | "any" = "Accra"): DiscoverQuery {
  const cityRaw = first(params.city);
  return {
    q: first(params.q),
    city: cityRaw ? cityOf(cityRaw) : defaultCity,
    category: categoryOf(first(params.category)),
    when: whenOf(first(params.when)),
    date: first(params.date),
    price: priceOf(first(params.price)),
  };
}

export function discoverHref(query: DiscoverQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.city !== "any") params.set("city", query.city.toLowerCase());
  if (query.category !== "any") params.set("category", query.category);
  if (query.when !== "any") params.set("when", query.when);
  if (query.when === "date" && query.date) params.set("date", query.date);
  if (query.price !== "any") params.set("price", query.price);
  const search = params.toString();
  return search ? `/search?${search}` : "/search";
}

export function filterSummary(query: DiscoverQuery): string {
  const city = query.city === "any" ? "Any city" : query.city;
  const when =
    query.when === "any"
      ? "Any date"
      : query.when === "today"
        ? "Today"
        : query.when === "weekend"
          ? "This weekend"
          : query.when === "next30"
            ? "Next 30 days"
            : query.date || "Pick dates";
  const category =
    query.category === "any" ? "" : (CATEGORIES.find((item) => item.id === query.category)?.name ?? query.category);
  return [city, when, category].filter(Boolean).join(" · ");
}

export function whenLabel(when: DiscoverWhen): string {
  if (when === "any") return "Any date";
  if (when === "today") return "Today";
  if (when === "weekend") return "This weekend";
  if (when === "next30") return "Next 30 days";
  if (when === "date") return "Pick dates";
  const unreachable: never = when;
  return unreachable;
}
