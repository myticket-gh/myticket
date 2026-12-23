import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EventCard, posterPlace } from "@/components/home/EventCard";
import { Hero } from "@/components/home/Hero";
import { memoryStore } from "@/lib/checkout/memory";
import { allInPesewas } from "@/lib/discover/format";
import { HomeScreen } from "@/components/home/HomeScreen";
import {
  buildHome,
  clampFeaturedIndex,
  displayedLists,
  eventCountLabel,
  eventMatches,
  formatHomePrice,
  formatPickedDay,
  liveCount,
  loadExampleEvents,
  priceBand,
  projectHome,
  searchSuggestions,
  type HomeEvent,
  type HomeFilters,
} from "@/lib/events/home";

const WEDNESDAY = new Date("2026-12-09T12:00:00.000Z");

function filters(partial: Partial<HomeFilters> = {}): HomeFilters {
  return {
    city: "Accra",
    when: { kind: "any" },
    category: "any",
    price: "any",
    query: "",
    ...partial,
  };
}

function event(partial: Partial<HomeEvent> & Pick<HomeEvent, "id" | "startsAt">): HomeEvent {
  return {
    title: partial.title ?? "Sample",
    venue: partial.venue ?? "Hall",
    city: partial.city ?? "Accra",
    category: partial.category ?? "music",
    pricePesewas: partial.pricePesewas ?? 25000,
    priceLabel: partial.priceLabel ?? "GH¢\u00a0250.00",
    fromPrice: partial.fromPrice ?? false,
    poster: partial.poster === undefined ? "/home/posters/p01.jpg" : partial.poster,
    posterWidth: 800,
    posterHeight: 800,
    featured: partial.featured ?? false,
    whenLabel: partial.whenLabel ?? "Fri 11 Dec · 7:00 PM",
    timeLabel: partial.timeLabel ?? "7:00 PM",
    dayLabel: partial.dayLabel ?? "Fri 11 Dec",
    href: partial.href ?? null,
    dayKey: partial.dayKey ?? "2026-12-12",
    startsAt: partial.startsAt,
    id: partial.id,
  };
}

describe("homepage loading shell", () => {
  it("does not render a second site header while the homepage streams", () => {
    const loading = readFileSync("src/app/(home)/loading.tsx", "utf8");
    expect(loading).toContain("hm-root");
    expect(loading).not.toContain("DiscoverShell");
    expect(loading).not.toContain("SiteHeader");
    expect(loading).not.toContain("hm-nav");
  });
});

describe("example loader", () => {
  it("returns a future set with at most three featured events", () => {
    const events = loadExampleEvents(WEDNESDAY);
    expect(events.length).toBeGreaterThan(0);
    expect(events.filter((item) => item.featured).length).toBeLessThanOrEqual(3);
    expect(events.filter((item) => item.featured).length).toBeGreaterThan(0);
    for (const item of events) {
      expect(new Date(item.startsAt).getTime()).toBeGreaterThan(WEDNESDAY.getTime());
      expect(item.priceLabel === "Free" || item.priceLabel.includes("\u00a0")).toBe(true);
    }
  });

  it("links every fixed-set event on a stable slug", () => {
    const events = loadExampleEvents(WEDNESDAY);
    const hrefs = events.map((item) => item.href);
    expect(events).toHaveLength(19);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.every((href) => href?.startsWith("/e/"))).toBe(true);
    expect(hrefs).toContain("/e/example-highlife");
    expect(hrefs).toContain("/e/example-listening");
  });

  it("keeps the linked example pages on a rolling offset and drops events that have started", () => {
    const later = new Date("2028-01-01T00:00:00.000Z");
    const events = loadExampleEvents(later);
    for (const href of ["/e/example-highlife", "/e/example-listening"]) {
      const item = events.find((event) => event.href === href);
      expect(item, href).toBeDefined();
      expect(new Date(item?.startsAt ?? 0).getTime()).toBeGreaterThan(later.getTime());
    }
    const sundayEvening = new Date("2026-12-13T18:00:00.000Z");
    const evening = loadExampleEvents(sundayEvening);
    expect(evening.find((item) => item.id === "jazz")).toBeUndefined();
    expect(evening.find((item) => item.href === "/e/example-highlife")).toBeDefined();
  });
});

describe("home groups and filters", () => {
  it("derives weekend, coming up, and counts from the dates", () => {
    const home = buildHome(WEDNESDAY);
    expect(home.featured.length).toBeGreaterThan(0);
    expect(home.featured.length).toBeLessThanOrEqual(3);
    expect(home.weekend.length).toBeGreaterThan(0);
    expect(home.comingUp.length).toBeGreaterThan(0);
    const listed = [...home.weekend, ...home.comingUp.flatMap((day) => day.events)];
    expect(listed.some((item) => item.featured)).toBe(false);
    const accra = home.cityCounts.find((city) => city.city === "Accra");
    expect(accra?.count).toBe(home.events.filter((item) => item.city === "Accra").length);
    const music = home.categoryCounts.find((category) => category.id === "music");
    expect(music?.count).toBe(
      home.events.filter((item) => item.city === "Accra" && item.category === "music").length,
    );
    expect(home.cityCounts.find((city) => city.city === "Kumasi")?.count).toBe(0);
  });

  it("filters by when, category, and price", () => {
    const home = buildHome(WEDNESDAY);
    const sample = home.weekend[0];
    expect(sample).toBeTruthy();
    expect(eventMatches(sample, filters({ when: { kind: "weekend" } }), WEDNESDAY)).toBe(true);
    expect(eventMatches(sample, filters({ category: "sport" }), WEDNESDAY)).toBe(sample.category === "sport");
    expect(priceBand(0)).toBe("free");
    expect(priceBand(5000)).toBe("under-100");
    expect(priceBand(25000)).toBe("100-to-500");
    expect(priceBand(1_250_000)).toBe("over-500");
    expect(eventMatches(sample, filters({ price: "free" }), WEDNESDAY)).toBe(sample.pricePesewas === 0);
    const priced = event({ id: "p", startsAt: "2026-12-12T12:00:00.000Z", pricePesewas: 1_250_000 });
    expect(eventMatches(priced, filters({ price: "over-500" }), WEDNESDAY)).toBe(true);
    expect(eventMatches(priced, filters({ query: "no-such-title" }), WEDNESDAY)).toBe(false);
    expect(eventCountLabel(0)).toBe("0 events");
    expect(eventCountLabel(1)).toBe("1 event");
    expect(eventCountLabel(2)).toBe("2 events");
  });

  it("does not narrow the list until a date is chosen", () => {
    const home = buildHome(WEDNESDAY);
    const open = displayedLists(home, filters());
    const pending = displayedLists(home, filters({ when: { kind: "date", isoDate: "" } }));
    const openCount = liveCount(open.featured, open.weekend, open.comingUp);
    const pendingCount = liveCount(pending.featured, pending.weekend, pending.comingUp);
    expect(pendingCount).toBe(openCount);
    expect(eventCountLabel(pendingCount)).toBe(eventCountLabel(openCount));
    expect(pendingCount).toBeGreaterThan(0);
    const sample = home.events[0];
    expect(sample).toBeTruthy();
    expect(eventMatches(sample, filters({ when: { kind: "date", isoDate: "" } }), WEDNESDAY)).toBe(true);
    const picked = displayedLists(home, filters({ when: { kind: "date", isoDate: sample.dayKey } }));
    const pickedCount = liveCount(picked.featured, picked.weekend, picked.comingUp);
    expect(pickedCount).toBeGreaterThan(0);
    expect(pickedCount).toBeLessThan(openCount);
    expect(formatPickedDay("2026-12-19")).toBe("Sat 19 Dec 2026");
    expect(formatPickedDay("")).toBe("");
  });

  it("counts a featured comedy event in the live total", () => {
    const home = buildHome(WEDNESDAY);
    const lists = displayedLists(home, filters({ category: "comedy" }));
    const catalogue = projectHome(
      home.events.filter((event) => event.city === "Accra"),
      "Accra",
      WEDNESDAY,
    );
    const tile = catalogue.categoryCounts.find((item) => item.id === "comedy")?.count ?? 0;
    const live = liveCount(lists.featured, lists.weekend, lists.comingUp);
    expect(lists.featured.map((item) => item.title)).toContain("Kwaku’s Comedy Night");
    expect(live).toBe(tile);
    expect(live).toBeGreaterThan(0);
  });

  it("suggests Highlife Night from the full list", () => {
    const home = buildHome(WEDNESDAY);
    const firstSix = home.events.filter((event) => event.city === "Accra").slice(0, 6);
    expect(firstSix.map((item) => item.title)).not.toContain("Highlife Night");
    const matches = searchSuggestions(home.events, "Accra", "Highlife");
    expect(matches.map((item) => item.title)).toContain("Highlife Night");
    expect(matches.length).toBeLessThanOrEqual(6);
  });

  it("suggests Beach Yoga when the query matches its category", () => {
    const home = buildHome(WEDNESDAY);
    const suggestions = searchSuggestions(home.events, "Accra", "sport");
    expect(suggestions.map((item) => item.title)).toContain("Beach Yoga at Sunrise");
    const listed = displayedLists(home, filters({ query: "sport" }));
    const titles = [...listed.featured, ...listed.weekend, ...listed.comingUp.flatMap((day) => day.events)].map(
      (item) => item.title,
    );
    expect(titles).toContain("Beach Yoga at Sunrise");
  });

  it("keeps this Monday's Beach Yoga class when 06:00 is still ahead", () => {
    const early = buildHome(new Date("2026-12-14T05:00:00.000Z"));
    expect(early.events.find((item) => item.id === "yoga")?.startsAt).toBe("2026-12-14T06:00:00.000Z");
    const later = buildHome(new Date("2026-12-14T06:30:00.000Z"));
    expect(later.events.find((item) => item.id === "yoga")?.startsAt).toBe("2026-12-21T06:00:00.000Z");
  });

  it("treats a city with no events as empty and offers one action", () => {
    const home = buildHome(WEDNESDAY);
    const kumasi = home.events.filter((item) => item.city === "Kumasi");
    expect(kumasi).toEqual([]);
    const listed = [...home.weekend, ...home.comingUp.flatMap((day) => day.events)].filter(
      (item) => eventMatches(item, filters({ city: "Kumasi" }), WEDNESDAY),
    );
    expect(listed).toEqual([]);
    const html = renderToStaticMarkup(
      createElement(HomeScreen, {
        home: { ...home, city: "Kumasi", featured: [], weekend: [], comingUp: [], events: [] },
        signedIn: false,
      }),
    );
    expect(html).toContain("Show Accra events");
    expect(html).toContain("No events in Kumasi");
    expect(html).not.toContain("No example events");
  });

  it("does not put Example in a homepage title or venue", () => {
    const events = loadExampleEvents(WEDNESDAY);
    const highlife = events.find((item) => item.href === "/e/example-highlife");
    const listening = events.find((item) => item.href === "/e/example-listening");
    expect(highlife?.title).toBe("Highlife Night");
    expect(listening?.title).toBe("Free Listening Session");
    const live = loadExampleEvents(new Date());
    for (const slug of ["example-highlife", "example-listening"] as const) {
      const page = memoryStore().getEvent(slug);
      const card = live.find((item) => item.href === `/e/${slug}`);
      expect(page?.title).toBe(card?.title);
      expect(page?.venue).toBe(card?.venue);
      expect(page?.startsAt).toBe(card?.startsAt);
      const shown = `${page?.title} ${page?.venue} ${page?.hostName} ${page?.posterUrl}`;
      expect(shown.toLowerCase()).not.toContain("example");
    }
    for (const item of events) {
      expect(`${item.title} ${item.venue}`.toLowerCase()).not.toContain("example");
    }
    const html = renderToStaticMarkup(createElement(HomeScreen, { home: buildHome(WEDNESDAY), signedIn: false }));
    const visible = html.replace(/<[^>]+>/g, " ");
    expect(visible.toLowerCase()).not.toContain("example");
    for (const label of html.match(/aria-label="([^"]*)"/g) ?? []) {
      expect(label.toLowerCase()).not.toContain("example");
    }
    for (const alt of html.match(/alt="([^"]*)"/g) ?? []) {
      expect(alt.toLowerCase()).not.toContain("example");
    }
  });

  it("describes the placeholder events without calling them samples", () => {
    expect(memoryStore().getEvent("example-highlife")?.description).toBe("An evening of live highlife in Accra.");
    expect(memoryStore().getEvent("example-listening")?.description).toBe("An afternoon listening session.");
    expect(memoryStore().getEvent("example-ended")?.description).toBe("An evening in Accra.");
    expect(memoryStore().getEvent("example-paused")?.description).toBe("Sales are paused. Buyers are not shown the numbers.");
    for (const slug of ["example-highlife", "example-listening", "example-ended", "example-private", "example-paused"] as const) {
      const description = memoryStore().getEvent(slug)?.description ?? "";
      expect(description.toLowerCase()).not.toMatch(/sample|not real|\bdemo\b|placeholder|test event|try checkout/);
    }
  });

  it("clamps the featured index when the list shrinks", () => {
    expect(clampFeaturedIndex(2, 1)).toBe(0);
    expect(clampFeaturedIndex(2, 3)).toBe(2);
    expect(clampFeaturedIndex(0, 3)).toBe(0);
    expect(clampFeaturedIndex(5, 2)).toBe(1);
    expect(clampFeaturedIndex(-1, 3)).toBe(0);
  });
});

describe("event card worst cases", () => {
  it("renders a long title, a one-word title, a missing poster, and a large price", () => {
    const longTitle = "Accra Food and Wine Festival weekend with twelve chefs and a live highlife band tonight";
    expect(longTitle.length).toBeGreaterThanOrEqual(80);
    const longHtml = renderToStaticMarkup(
      createElement(EventCard, {
        event: event({
          id: "long",
          startsAt: "2026-12-12T12:00:00.000Z",
          title: longTitle,
          pricePesewas: 1_250_000,
          priceLabel: "From GH¢\u00a012,500.00",
          poster: null,
        }),
        layout: "grid",
      }),
    );
    expect(longHtml).toContain(longTitle);
    expect(longHtml).not.toContain("hm-example-badge");
    expect(longHtml).toContain("From GH¢\u00a012,500.00");
    expect(longHtml).not.toContain("<a ");
    expect(longHtml).toContain("hm-poster-fallback");

    const shortHtml = renderToStaticMarkup(
      createElement(EventCard, {
        event: event({ id: "jo", startsAt: "2026-12-12T12:00:00.000Z", title: "Jo", href: "/e/example-listening" }),
        layout: "grid",
      }),
    );
    expect(shortHtml).toContain(">Jo<");
    expect(shortHtml).toContain('href="/e/example-listening"');
  });

  it("renders zero featured as hero content only and three featured in a row", () => {
    const none = buildHome(WEDNESDAY);
    const empty = { ...none, featured: [] };
    const html = renderToStaticMarkup(createElement(HomeScreen, { home: empty, signedIn: false }));
    expect(html).not.toContain("hm-featured");
    expect(html).toMatch(/What’s on<br\/>in|What&#x2019;s on<br\/>in/);

    const three = none.events.filter((item) => item.featured).slice(0, 3);
    expect(three.length).toBe(3);
    const withThree = renderToStaticMarkup(
      createElement(HomeScreen, { home: { ...none, featured: three }, signedIn: false }),
    );
    expect(withThree.match(/hm-featured-card/g)?.length).toBe(3);
    expect(withThree).not.toContain("hm-feat-badge");
    expect(withThree).not.toContain("Paid placements");
    expect(withThree).not.toContain("hm-o3");
    expect(withThree).toContain('href="/events"');
    expect(withThree).toContain('href="/category/music"');
  });

  it("never paints a Featured badge on homepage cards and names each poster", () => {
    const featured = renderToStaticMarkup(
      createElement(EventCard, {
        event: event({
          id: "feat",
          startsAt: "2026-12-12T12:00:00.000Z",
          featured: true,
          title: "Highlife Night",
          href: "/e/example-highlife",
          poster: "/home/posters/p17.jpg",
        }),
        layout: "featured",
      }),
    );
    expect(featured).not.toContain("hm-feat-badge");
    expect(featured).not.toContain(">Featured<");
    expect(featured).toContain('alt="Highlife Night event poster"');

    const grid = renderToStaticMarkup(
      createElement(EventCard, {
        event: event({
          id: "grid",
          startsAt: "2026-12-12T12:00:00.000Z",
          featured: false,
          title: "Free Listening Session",
          href: "/e/example-listening",
          poster: "/home/posters/p18.jpg",
        }),
        layout: "grid",
      }),
    );
    expect(grid).not.toContain("hm-feat-badge");
    expect(grid).toContain('alt="Free Listening Session event poster"');
  });

  it("renders swipeable hero event cards without a Featured badge or a search field", () => {
    const html = renderToStaticMarkup(
      createElement(Hero, { city: "Accra", cityOpen: false, onOpenCity: () => undefined }),
    );
    expect(html).toContain("hm-hero-cards");
    expect(html).toContain('href="/e/');
    expect(html).toMatch(/alt="[^"]+ event poster"/);
    expect(html).not.toContain("hm-feat-badge");
    expect(html).not.toContain(">Featured<");
    expect(html).not.toContain('type="search"');
    expect(html).toContain("Explore events");
    expect(html).toContain("Previous hero event");
    expect(html).toContain("Next hero event");
    expect(html).toContain('draggable="false"');
    expect(html).toContain('aria-current="true"');
    expect(html).not.toContain('role="tablist"');
  });

  it("shows Your ticket when signed in and Sign in when signed out", () => {
    const home = buildHome(WEDNESDAY);
    const out = renderToStaticMarkup(createElement(HomeScreen, { home, signedIn: false }));
    expect(out).toContain("Sign in");
    expect(out).toContain('href="/auth/sign-in"');
    expect(out).not.toContain("Your ticket");
    const inn = renderToStaticMarkup(createElement(HomeScreen, { home, signedIn: true }));
    expect(inn).toContain('aria-label="Your tickets"');
    expect(inn).toContain('href="/tickets"');
    expect(inn).toContain('aria-label="Account"');
    expect(inn).not.toContain('href="/auth/sign-in"');
  });

  it("links header and footer items to real paths", () => {
    const html = renderToStaticMarkup(createElement(HomeScreen, { home: buildHome(WEDNESDAY), signedIn: false }));
    for (const path of [
      "/search",
      "/help",
      "/events?price=free",
      "/pricing",
      "/featured",
      "/gate/example",
      "/faqs",
      "/contact",
      "/refunds",
      "/report",
      "/terms",
      "/privacy",
      "/cookies",
      "/account/delete",
      "/organizer",
      "/find",
      "/organizer",
      "/#weekend",
      "/events",
      "/category/music",
      "/category/nightlife",
    ]) {
      expect(html, path).toContain(`href="${path}"`);
    }
    expect(html).not.toContain('href="#"');
    expect(html).not.toContain('href="/explore"');
    expect(html).not.toContain("Example events. Not real.");
    expect(html).not.toContain("hm-strip");
    expect(html).not.toContain("hm-example-badge");
    expect(html).not.toContain(">Example<");
    expect(html).not.toContain("example-poster.svg");
  });
});

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function accraCalendar(iso: string): { year: number; month: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const number = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const year = number("year");
  const month = number("month");
  const day = number("day");
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

function spanText(html: string, className: string): string {
  const match = html.match(new RegExp(`<span class="${className}"[^>]*>([^<]*)</span>`));
  expect(match, className).not.toBeNull();
  return (match?.[1] ?? "")
    .replaceAll("&amp;", "&")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');
}

const DATE_RULE_DAYS = [
  ["9 Dec", "2026-12-09T12:00:00.000Z"],
  ["28 Dec", "2026-12-28T12:00:00.000Z"],
  ["2 Jan", "2027-01-02T11:00:00.000Z"],
  ["15 Jun", "2026-06-15T12:00:00.000Z"],
] as const;

function upcomingNewYearSunday(now: Date): string {
  const today = accraCalendar(now.toISOString());
  for (const year of [today.year, today.year + 1, today.year + 2]) {
    const jan1 = new Date(Date.UTC(year, 0, 1));
    const jan1Weekday = jan1.getUTCDay();
    const forward = (7 - jan1Weekday) % 7;
    const back = jan1Weekday;
    const delta = forward === 0 ? 0 : forward < back ? forward : -back;
    const sunday = new Date(Date.UTC(year, 0, 1 + delta));
    const atFour = new Date(Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate(), 16, 0, 0));
    if (atFour.getTime() > now.getTime()) return atFour.toISOString().slice(0, 10);
  }
  throw new Error("no New Year Sunday");
}

describe("event dates stay believable", () => {
  for (const [label, iso] of DATE_RULE_DAYS) {
    it(`keeps the weekday, the season, and the future on ${label}`, () => {
      const now = new Date(iso);
      const home = buildHome(now);
      expect(home.featured.length).toBeGreaterThan(0);
      expect(home.weekend.length).toBeGreaterThan(0);
      expect(home.comingUp.length).toBeGreaterThan(0);

      for (const item of home.events) {
        const when = accraCalendar(item.startsAt);
        expect(new Date(item.startsAt).getTime(), item.id).toBeGreaterThan(now.getTime());
        const title = item.title.toLowerCase();
        if (/\bsundays?\b/.test(title)) expect(when.weekday, item.id).toBe(0);
        if (title.includes("new year’s eve")) {
          expect(when.month, item.id).toBe(12);
          expect(when.day, item.id).toBe(31);
          expect(item.timeLabel).toBe("9:00 PM");
        }
        if (/\b(december|christmas|carols|detty)\b/.test(title)) expect(when.month, item.id).toBe(12);
      }

      const live = home.events.find((item) => item.id === "highlife-sundays");
      expect(live).toBeTruthy();
      const daysOut = (new Date(live?.startsAt ?? 0).getTime() - now.getTime()) / 86_400_000;
      expect(daysOut).toBeGreaterThanOrEqual(13);
      expect(daysOut).toBeLessThan(20);

      const special = home.events.find((item) => item.id === "highlife-new-year");
      expect(special?.dayKey).toBe(upcomingNewYearSunday(now));
    });
  }
});

describe("poster dates match the cards", () => {
  it("uses the same day, weekday, and venue on every poster and card", () => {
    const home = buildHome(WEDNESDAY);
    const weekendIds = new Set(home.weekend.map((item) => item.id));
    const comingIds = new Set(home.comingUp.flatMap((group) => group.events.map((item) => item.id)));
    const posters = home.events.map((item) => item.poster);
    expect(posters.every((poster) => poster?.match(/^\/home\/posters\/p\d\d\.jpg$/))).toBe(true);
    expect(new Set(posters).size).toBe(posters.length);

    const today = accraCalendar(WEDNESDAY.toISOString());
    const daysUntilFriday = today.weekday === 5 ? 0 : today.weekday === 6 ? -1 : today.weekday === 0 ? -2 : 5 - today.weekday;
    const friday = new Date(Date.UTC(today.year, today.month - 1, today.day + daysUntilFriday));
    const sunday = new Date(Date.UTC(today.year, today.month - 1, today.day + daysUntilFriday + 2));
    const keyOf = (date: Date) => date.toISOString().slice(0, 10);

    for (const item of home.events) {
      const calendar = accraCalendar(item.startsAt);
      const month = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", month: "short" }).format(new Date(item.startsAt));
      const dayLabel = `${WEEKDAY_NAMES[calendar.weekday]} ${calendar.day} ${month}`;
      expect(item.dayLabel).toBe(dayLabel);
      expect(WEEKDAY_NAMES[calendar.weekday]).toBe(item.dayLabel.slice(0, 3));
      expect(item.whenLabel.startsWith(`${item.dayLabel} ·`)).toBe(true);
      expect(item.priceLabel).toBe(formatHomePrice(allInPesewas(item.pricePesewas), item.fromPrice));
      expect(item.city).toBe(home.city);

      const onWeekend = item.dayKey >= keyOf(friday) && item.dayKey <= keyOf(sunday);
      if (item.featured) {
        expect(weekendIds.has(item.id)).toBe(false);
        expect(comingIds.has(item.id)).toBe(false);
      } else if (onWeekend) {
        expect(weekendIds.has(item.id)).toBe(true);
        expect([5, 6, 0]).toContain(calendar.weekday);
      } else {
        expect(comingIds.has(item.id)).toBe(true);
        expect(weekendIds.has(item.id)).toBe(false);
      }

      const layout = item.featured ? "featured" : weekendIds.has(item.id) ? "grid" : "list";
      const html = renderToStaticMarkup(createElement(EventCard, { event: item, layout }));
      if (layout === "list") {
        expect(html).not.toContain("hm-poster-date");
        expect(html).not.toContain("hm-poster-line");
      } else {
        expect(spanText(html, "hm-poster-date")).toBe(item.dayLabel);
        expect(spanText(html, "hm-poster-venue")).toBe(posterPlace(item.venue));
        expect(spanText(html, "hm-poster-venue")).not.toMatch(/…|\.\.\./);
      }
      expect(spanText(html, "hm-title")).toBe(item.title);
      expect(spanText(html, "hm-where")).toBe(item.venue);
      expect(spanText(html, "hm-price")).toBe(item.priceLabel);
      expect(spanText(html, "hm-when")).toBe(layout === "list" ? item.timeLabel : item.whenLabel);
    }

    for (const group of home.comingUp) {
      expect(group.label).toBe(group.events[0]?.dayLabel);
      for (const item of group.events) expect(item.dayLabel).toBe(group.label);
    }
  });
});
