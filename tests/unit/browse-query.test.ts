import { describe, expect, it } from "vitest";

import {
  browseHref,
  categoryFromSlug,
  filtersAreActive,
  parseBrowseQuery,
  sortBrowseEvents,
} from "@/components/discover/browse-query";
import { CATEGORIES } from "@/lib/events/home";
import type { DiscoverEvent } from "@/lib/discover/types";

function event(patch: Partial<DiscoverEvent> & Pick<DiscoverEvent, "id" | "startsAt" | "featured">): DiscoverEvent {
  return {
    title: patch.id,
    venue: "Venue",
    city: "Accra",
    category: "music",
    categoryName: "Music",
    host: "Host",
    whenLabel: "SAT 19 DEC · 4 PM",
    priceLabel: "GH¢ 100.00",
    pricePesewas: 10000,
    soldOut: false,
    href: `/e/${patch.id}`,
    posterSrc: null,
    art: null,
    ...patch,
  };
}

describe("browse URL helpers", () => {
  it("resolves every canonical category slug and rejects unknown slugs", () => {
    for (const category of CATEGORIES) {
      expect(categoryFromSlug(category.id)).toEqual(category);
    }
    expect(categoryFromSlug("MUSIC")).toEqual(CATEGORIES.find((item) => item.id === "music"));
    expect(categoryFromSlug("unknown-fest")).toBeNull();
    expect(categoryFromSlug("")).toBeNull();
  });

  it("parses shareable When, Price, City, Category, and sort params", () => {
    const parsed = parseBrowseQuery(
      { when: "weekend", price: "free", city: "kumasi", category: "comedy", sort: "popular", q: "laugh" },
      { defaultCity: "any" },
    );
    expect(parsed).toMatchObject({
      q: "laugh",
      city: "Kumasi",
      category: "comedy",
      when: "weekend",
      price: "free",
      sort: "popular",
    });
  });

  it("defaults sort to date and city to any on the all-events listing", () => {
    const parsed = parseBrowseQuery({}, { defaultCity: "any" });
    expect(parsed.sort).toBe("date");
    expect(parsed.city).toBe("any");
    expect(parsed.when).toBe("any");
    expect(parsed.price).toBe("any");
    expect(parsed.category).toBe("any");
  });

  it("writes shareable hrefs for /events, /category/[slug], and /search", () => {
    const query = parseBrowseQuery(
      { when: "today", price: "paid", city: "accra", category: "music", sort: "popular" },
      { defaultCity: "any" },
    );
    expect(browseHref("/events", query)).toBe("/events?city=accra&category=music&when=today&price=paid&sort=popular");
    expect(browseHref("/category/music", { ...query, category: "music" })).toBe(
      "/category/music?city=accra&when=today&price=paid&sort=popular",
    );
    expect(browseHref("/search", { ...query, q: "afrobeats" })).toBe(
      "/search?q=afrobeats&city=accra&category=music&when=today&price=paid&sort=popular",
    );
    expect(browseHref("/events", parseBrowseQuery({}, { defaultCity: "any" }))).toBe("/events");
  });

  it("omits the locked category from category-page URLs and reports active filters", () => {
    const locked = parseBrowseQuery({ city: "tema", when: "weekend" }, { defaultCity: "any", lockCategory: "music" });
    expect(locked.category).toBe("music");
    expect(browseHref("/category/music", locked, { lockCategory: true })).toBe("/category/music?city=tema&when=weekend");
    expect(filtersAreActive(locked, { ignoreCategory: true })).toBe(true);
    expect(filtersAreActive(parseBrowseQuery({}, { defaultCity: "any", lockCategory: "music" }), { ignoreCategory: true })).toBe(
      false,
    );
  });

  it("sorts by start date or by featured-first popularity", () => {
    const laterFeatured = event({ id: "later-featured", startsAt: "2026-12-20T16:00:00.000Z", featured: true });
    const soonerPlain = event({ id: "sooner-plain", startsAt: "2026-12-18T16:00:00.000Z", featured: false });
    const soonerFeatured = event({ id: "sooner-featured", startsAt: "2026-12-19T16:00:00.000Z", featured: true });
    const rows = [laterFeatured, soonerPlain, soonerFeatured];

    expect(sortBrowseEvents(rows, "date").map((item) => item.id)).toEqual([
      "sooner-plain",
      "sooner-featured",
      "later-featured",
    ]);
    expect(sortBrowseEvents(rows, "popular").map((item) => item.id)).toEqual([
      "sooner-featured",
      "later-featured",
      "sooner-plain",
    ]);
  });
});
