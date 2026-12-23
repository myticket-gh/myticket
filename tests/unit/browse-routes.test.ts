import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CATEGORIES } from "@/lib/events/home";
import { categoryFromSlug } from "@/components/discover/browse-query";

const root = path.resolve(__dirname, "../..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("browse routes", () => {
  it("ships dedicated /events and /category/[slug] pages with metadata", () => {
    const events = read("src/app/events/page.tsx");
    const category = read("src/app/category/[slug]/page.tsx");
    expect(events).toContain("All events");
    expect(events).toContain("generateMetadata");
    expect(category).toContain("generateMetadata");
    expect(category).toContain("notFound");
    expect(category).toContain("categoryFromSlug");
  });

  it("keeps category slugs aligned with the canonical CATEGORIES list", () => {
    expect(CATEGORIES.map((item) => item.id)).toEqual([
      "music",
      "nightlife",
      "food",
      "art",
      "comedy",
      "church",
      "talk",
      "sport",
      "family",
    ]);
    expect(categoryFromSlug("food")?.name).toBe("Food & drink");
  });

  it("uses the unified browse shell on search, events, and category pages", () => {
    for (const file of ["src/app/search/page.tsx", "src/app/events/page.tsx", "src/app/category/[slug]/page.tsx"]) {
      const source = read(file);
      expect(source).toContain("BrowseScreen");
    }
  });

  it("renders browse posters with next/image and no lint suppression", () => {
    const card = read("src/components/discover/BrowseEventCard.tsx");
    expect(card).not.toContain("no-img-element");
    expect(card).toContain('from "next/image"');
    expect(card).toContain("unoptimized");
    expect(card).not.toMatch(/<img[\s>]/);
    expect(card).not.toContain("br-featured");
    expect(card).toContain("event poster");
  });

  it("keeps the listing search input id as ds-q for existing homepage e2e", () => {
    const screen = read("src/components/discover/BrowseScreen.tsx");
    expect(screen).toContain('htmlFor="ds-q"');
    expect(screen).toContain('id="ds-q"');
    expect(screen).not.toContain("br-q");
  });

  it("preserves a custom date when the listing search form submits", () => {
    const screen = read("src/components/discover/BrowseScreen.tsx");
    expect(screen).toContain('name="date"');
    expect(screen).toContain("query.date");
  });

  it("lets generateMetadata own the document title", () => {
    const screen = read("src/components/discover/BrowseScreen.tsx");
    expect(screen).not.toContain("BrowseTitle");
    expect(screen).not.toContain("document.title");
  });

  it("ships a category loading skeleton matching the events browse shell", () => {
    const loading = read("src/app/category/[slug]/loading.tsx");
    const eventsLoading = read("src/app/events/loading.tsx");
    expect(loading).toContain("BrowseScreen");
    expect(loading).toContain("skeleton");
    expect(loading).toContain("hm-root");
    expect(loading).not.toContain("DiscoverShell");
    expect(eventsLoading).toContain("skeleton");
    expect(eventsLoading).toContain("hm-root");
    expect(eventsLoading).not.toContain("DiscoverShell");
    const layout = read("src/app/category/[slug]/layout.tsx");
    expect(layout).toContain("notFound");
    expect(layout).toContain("categoryFromSlug");
  });

  it("builds filter menus as listboxes with option buttons as direct children", () => {
    const filters = read("src/components/discover/BrowseFilters.tsx");
    expect(filters).toContain('role="listbox"');
    expect(filters).toContain('role="option"');
    expect(filters).not.toMatch(/<ul[^>]*role="listbox"/);
    expect(filters).not.toMatch(/<li[\s>]/);
  });
});
