import { CATEGORIES, CITIES, type CategoryId, type CityId } from "@/lib/events/home";
import { parseDiscoverQuery } from "@/lib/discover/query";
import type { DiscoverEvent, DiscoverQuery } from "@/lib/discover/types";

export type BrowseSort = "date" | "popular";

export type BrowseQuery = DiscoverQuery & { sort: BrowseSort };

export type BrowsePath = "/events" | "/search" | `/category/${string}`;

type Raw = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

export function categoryFromSlug(slug: string): (typeof CATEGORIES)[number] | null {
  const needle = slug.trim().toLowerCase();
  if (!needle) return null;
  return CATEGORIES.find((item) => item.id === needle) ?? null;
}

export function parseBrowseQuery(
  params: Raw,
  options: { defaultCity?: CityId | "any"; lockCategory?: CategoryId } = {},
): BrowseQuery {
  const parsed = parseDiscoverQuery(params, options.defaultCity ?? "any");
  const sort: BrowseSort = first(params.sort) === "popular" ? "popular" : "date";
  return {
    ...parsed,
    category: options.lockCategory ?? parsed.category,
    sort,
  };
}

export function browseHref(
  path: BrowsePath,
  query: BrowseQuery,
  options: { lockCategory?: boolean } = {},
): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.city !== "any") params.set("city", query.city.toLowerCase());
  const lockCategory = options.lockCategory || path.startsWith("/category/");
  if (!lockCategory && query.category !== "any") params.set("category", query.category);
  if (query.when !== "any") params.set("when", query.when);
  if (query.when === "date" && query.date) params.set("date", query.date);
  if (query.price !== "any") params.set("price", query.price);
  if (query.sort !== "date") params.set("sort", query.sort);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

export function filtersAreActive(query: BrowseQuery, options: { ignoreCategory?: boolean } = {}): boolean {
  if (query.city !== "any") return true;
  if (query.when !== "any") return true;
  if (query.price !== "any") return true;
  if (!options.ignoreCategory && query.category !== "any") return true;
  return false;
}

export function sortBrowseEvents(events: DiscoverEvent[], sort: BrowseSort): DiscoverEvent[] {
  const rows = [...events];
  if (sort === "popular") {
    return rows.sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return a.startsAt.localeCompare(b.startsAt);
    });
  }
  if (sort === "date") {
    return rows.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }
  const unreachable: never = sort;
  return unreachable;
}

export function browseWhenLabel(when: BrowseQuery["when"]): string {
  if (when === "any") return "Date";
  if (when === "today") return "Today";
  if (when === "weekend") return "This weekend";
  if (when === "next30") return "Next 30 days";
  if (when === "date") return "Pick dates";
  const unreachable: never = when;
  return unreachable;
}

export function browsePriceLabel(price: BrowseQuery["price"]): string {
  if (price === "any") return "Price";
  if (price === "free") return "Free";
  if (price === "paid") return "Paid";
  if (price === "under-100") return "Under GH¢ 100";
  const unreachable: never = price;
  return unreachable;
}

export function browseCityLabel(city: BrowseQuery["city"]): string {
  return city === "any" ? "City" : city;
}

export function browseCategoryLabel(category: BrowseQuery["category"]): string {
  if (category === "any") return "Category";
  return CATEGORIES.find((item) => item.id === category)?.name ?? "Category";
}

export const BROWSE_CITIES = CITIES;
export const BROWSE_CATEGORIES = CATEGORIES;
