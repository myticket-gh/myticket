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
});
