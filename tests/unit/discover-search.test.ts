import { describe, expect, it } from "vitest";

import { filterDiscover, listingCatalog, matchesDiscoverQuery } from "@/lib/discover/catalog";
import { isDiscoverListing, parseDiscoverQuery } from "@/lib/discover/query";
import type { DiscoverEvent, DiscoverQuery } from "@/lib/discover/types";

const now = new Date("2026-12-16T12:00:00.000Z");

function query(patch: Partial<DiscoverQuery> = {}): DiscoverQuery {
  return {
    q: "",
    city: "any",
    category: "any",
    when: "any",
    date: "",
    price: "any",
    ...patch,
  };
}

describe("discover search", () => {
  it("matches title, venue, host, and category", () => {
    const event: DiscoverEvent = {
      id: "one",
      title: "Highlife Night",
      venue: "Pavilion, Accra",
      city: "Accra",
      category: "music",
      categoryName: "Music",
      host: "Accra Collective",
      whenLabel: "SAT 19 DEC · 4 PM",
      priceLabel: "GH¢\u00a0100.00",
      pricePesewas: 10000,
      featured: false,
      soldOut: false,
      href: "/e/example-highlife",
      startsAt: "2026-12-19T16:00:00.000Z",
      posterSrc: null,
      art: null,
    };
    expect(matchesDiscoverQuery(event, "highlife")).toBe(true);
    expect(matchesDiscoverQuery(event, "pavilion")).toBe(true);
    expect(matchesDiscoverQuery(event, "accra collective")).toBe(true);
    expect(matchesDiscoverQuery(event, "music")).toBe(true);
    expect(matchesDiscoverQuery(event, "jazz brunch")).toBe(false);
  });

  it("finds Afrobeats Brunch and returns nothing for jazz brunch", () => {
    const catalog = listingCatalog(now);
    const hits = filterDiscover(catalog, query({ q: "afrobeats", city: "Accra" }), now);
    expect(hits.some((event) => event.title === "Afrobeats Brunch")).toBe(true);
    const empty = filterDiscover(catalog, query({ q: "jazz brunch", city: "Takoradi", when: "weekend" }), now);
    expect(empty).toEqual([]);
  });

  it("narrows music in Accra and keeps drafts out of the listing set", () => {
    const catalog = listingCatalog(now);
    const music = filterDiscover(catalog, query({ city: "Accra", category: "music" }), now);
    expect(music.length).toBeGreaterThan(0);
    expect(music.every((event) => event.city === "Accra" && event.category === "music")).toBe(true);
    expect(catalog.some((event) => event.id === "example-highlife")).toBe(true);
    expect(catalog.some((event) => /night a|draft/i.test(event.title))).toBe(false);
  });

  it("opens a listing only when the URL asks for one", () => {
    expect(isDiscoverListing({})).toBe(false);
    expect(isDiscoverListing({ q: "  " })).toBe(false);
    expect(isDiscoverListing({ q: "afrobeats" })).toBe(true);
    expect(isDiscoverListing({ category: "music", city: "accra" })).toBe(true);
    const parsed = parseDiscoverQuery({ q: "afrobeats", city: "accra", category: "music" });
    expect(parsed.city).toBe("Accra");
    expect(parsed.category).toBe("music");
  });
});
