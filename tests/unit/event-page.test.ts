import { afterEach, describe, expect, it, vi } from "vitest";

import { checkoutMessage } from "@/lib/checkout/copy";
import { eventIcs, googleCalendarHref } from "@/lib/events/calendar";
import { displayEventFromSeed } from "@/lib/events/display";
import type { HomeEvent } from "@/lib/events/home";
import { HOMEPAGE_SLUGS, homepageSlug } from "@/lib/events/slugs";
import { fetchPublicEvent, loadPublicEvent } from "@/lib/events/load";
import { blockReason, buyEnabled, buyLabel } from "@/lib/events/page-state";
import { selectRelated } from "@/lib/events/related";
import { ghanaWhen } from "@/lib/events/when";
import { ticketQuantityCap } from "@/lib/ui/quantity";
import type { PublicEvent } from "@/lib/events/types";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
  createPublicClient: () => ({ rpc }),
  createServiceClient: () => null,
}));

const base: PublicEvent = {
  id: "e1",
  slug: "harbour-highlife",
  title: "Harbour Highlife",
  venue: "Pavilion, Accra",
  description: "An evening of live highlife in Accra.",
  startsAt: "2027-06-18T19:00:00.000Z",
  endsAt: "2027-06-18T23:00:00.000Z",
  hostName: "Accra Collective",
  posterUrl: "/home/posters/p03.jpg",
  isExample: false,
  status: "published",
  privateLocked: false,
  capBlocked: false,
  whatsappSales: true,
  tiers: [{ id: "general", name: "General", pricePesewas: 10000, admitsCount: 1, remaining: 40 }],
};

describe("ticket quantity cap", () => {
  it("limits an order by people, stock, and 10 units", () => {
    expect(ticketQuantityCap(80, 1)).toBe(10);
    expect(ticketQuantityCap(3, 1)).toBe(3);
    expect(ticketQuantityCap(0, 1)).toBe(0);
    expect(ticketQuantityCap(10, 4)).toBe(2);
    expect(ticketQuantityCap(1, 4)).toBe(1);
    expect(ticketQuantityCap(40, 4)).toBe(2);
  });
});

describe("homepage slugs", () => {
  it("keeps a stable unique slug for every fixed-set event", () => {
    const slugs = Object.values(HOMEPAGE_SLUGS);
    expect(slugs).toHaveLength(19);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(homepageSlug("example-highlife")).toBe("example-highlife");
    expect(homepageSlug("example-listening")).toBe("example-listening");
    expect(homepageSlug("detty")).toBe("detty-december-block-party");
    expect(slugs.every((slug) => /^[a-z0-9-]+$/.test(slug))).toBe(true);
  });
});

describe("Ghana time", () => {
  it("labels an instant in Africa/Accra", () => {
    const when = ghanaWhen("2026-12-19T20:00:00.000Z");
    expect(when?.day).toContain("19");
    expect(when?.day).toContain("Dec");
    expect(when?.day).toContain("2026");
    expect(when?.time).toBe("8:00 PM Ghana time");
    expect(ghanaWhen("")).toBeNull();
  });
});

describe("calendar file", () => {
  it("builds an ics event and a Google Calendar link", () => {
    const input = {
      title: "Harbour Highlife",
      startsAt: "2027-06-18T19:00:00.000Z",
      endsAt: "2027-06-18T23:00:00.000Z",
      venue: "Pavilion, Accra",
    };
    const file = eventIcs(input);
    expect(file).toContain("BEGIN:VEVENT");
    expect(file).toContain("SUMMARY:Harbour Highlife");
    expect(file).toContain("DTSTART:20270618T190000Z");
    expect(file).toContain("DTEND:20270618T230000Z");
    expect(file).toContain("LOCATION:Pavilion\\, Accra");
    expect(googleCalendarHref(input)).toContain("calendar.google.com");
    expect(googleCalendarHref(input)).toContain("Harbour");
  });
});

describe("event page sale state", () => {
  it("keeps a stocked event open and a seed page closed", () => {
    expect(buyEnabled(blockReason(base))).toBe(true);
    expect(buyLabel(blockReason(base), base)).toBe("Get tickets");
    const seed = { ...base, displayOnly: true, tiers: [] };
    expect(blockReason(seed)).toBe("display_only");
    expect(buyEnabled("display_only")).toBe(false);
    expect(buyLabel("display_only", seed)).toBe("Get tickets");
    expect(blockReason({ ...base, tiers: [{ ...base.tiers[0], remaining: 0 }] })).toBe("sold_out");
    expect(blockReason(base, { waitlist: "offer" })).toBe("waitlist_offer");
    expect(buyLabel("waitlist_offer", base)).toBe("Join the waitlist");
  });
});

describe("buyer copy", () => {
  it("does not explain an organiser debt", () => {
    expect(checkoutMessage("organizer_debt")).toBe("Tickets aren't on sale right now.");
    expect(checkoutMessage("organizer_debt").toLowerCase()).not.toContain("debt");
    expect(checkoutMessage("too_many_people")).toContain("Crew of 4");
    expect(checkoutMessage("sales_held")).toContain("still valid");
  });
});

describe("read-only seed pages", () => {
  it("builds a display event for a homepage slug and keeps the stocked event buyable", async () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const now = new Date("2026-12-09T12:00:00.000Z");
    const seed = displayEventFromSeed("detty-december-block-party", now);
    const started = displayEventFromSeed("jazz-at-the-lighthouse", new Date("2026-12-13T18:00:00.000Z"));
    expect(started?.title).toBe("Jazz at the Lighthouse");
    expect(seed?.displayOnly).toBe(true);
    expect(seed?.title).toBe("Detty December Block Party");
    expect(seed?.tiers).toEqual([]);
    expect(seed?.listFrom).toBe(true);
    const highlife = await loadPublicEvent("example-highlife");
    expect(highlife?.title).toBe("Highlife Night");
    expect(highlife?.displayOnly).toBeFalsy();
    expect(highlife?.tiers.some((tier) => tier.remaining > 0)).toBe(true);
    expect(buyEnabled(blockReason(highlife!))).toBe(true);
  });
});

function remoteEnv() {
  vi.stubEnv("APP_ENV", "staging");
  vi.stubEnv("ENVIRONMENT", "staging");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "present");
}

describe("public event lookup", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    rpc.mockReset();
  });

  it("uses the seed only when the lookup succeeded and found nothing", async () => {
    remoteEnv();
    rpc.mockResolvedValue({ data: { found: false }, error: null });
    const seed = await fetchPublicEvent("detty-december-block-party", "");
    expect(seed?.displayOnly).toBe(true);
    expect(seed?.title).toBe("Detty December Block Party");
  });

  it("shows the error path when the lookup fails or times out, and does not cache that as not on sale", async () => {
    remoteEnv();
    rpc.mockResolvedValue({ data: null, error: { message: "db down" } });
    await expect(fetchPublicEvent("example-highlife", "")).rejects.toThrow("public_event_unavailable");
    await expect(fetchPublicEvent("example-highlife", "")).rejects.toThrow("public_event_unavailable");
    expect(rpc).toHaveBeenCalledTimes(2);

    rpc.mockImplementation(() => new Promise(() => {}));
    vi.useFakeTimers();
    const pending = fetchPublicEvent("example-highlife", "");
    const failed = expect(pending).rejects.toThrow("public_event_unavailable");
    await vi.advanceTimersByTimeAsync(4000);
    await failed;
  });

  it("keeps a stored event when the lookup finds it", async () => {
    remoteEnv();
    rpc.mockImplementation(async (name: string) => {
      if (name === "event_has_date_change") return { data: false, error: null };
      return {
        data: {
          found: true,
          id: "11111111-1111-4111-8111-111111111111",
          slug: "example-highlife",
          title: "Highlife Night",
          venue: "Pavilion, Accra",
          description: "Live highlife.",
          starts_at: "2027-01-08T19:00:00.000Z",
          ends_at: "2027-01-08T23:00:00.000Z",
          host_name: "Accra Collective",
          status: "published",
          tiers: [{ id: "general", name: "General", price_pesewas: 10000, admits_count: 1, remaining: 40 }],
        },
        error: null,
      };
    });
    const event = await fetchPublicEvent("example-highlife", "");
    expect(event?.displayOnly).toBeFalsy();
    expect(event?.title).toBe("Highlife Night");
    expect(event?.tiers[0]?.remaining).toBe(40);
  });
});

function homeCard(input: {
  id: string;
  title: string;
  city: HomeEvent["city"];
  category: HomeEvent["category"];
  startsAt: string;
  featured?: boolean;
  href: string;
}): HomeEvent {
  return {
    id: input.id,
    title: input.title,
    venue: "Hall",
    city: input.city,
    category: input.category,
    pricePesewas: 1000,
    priceLabel: "GH¢ 10.00",
    fromPrice: false,
    poster: null,
    posterWidth: 800,
    posterHeight: 800,
    featured: input.featured ?? false,
    startsAt: input.startsAt,
    whenLabel: "Soon",
    timeLabel: "7:00 PM",
    dayLabel: "Soon",
    dayKey: input.startsAt.slice(0, 10),
    href: input.href,
  };
}

describe("related rows", () => {
  const now = new Date("2026-12-09T12:00:00.000Z");
  const soon = "2026-12-20T19:00:00.000Z";
  const later = "2027-02-01T19:00:00.000Z";

  it("keeps More from upcoming and limits More like this to 30 days", () => {
    const catalog = [
      homeCard({ id: "self", title: "This night", city: "Accra", category: "music", startsAt: soon, href: "/e/self", featured: true }),
      homeCard({ id: "a", title: "One", city: "Accra", category: "music", startsAt: "2026-12-12T19:00:00.000Z", href: "/e/one" }),
      homeCard({ id: "b", title: "Two", city: "Accra", category: "music", startsAt: "2026-12-13T19:00:00.000Z", href: "/e/two", featured: true }),
      homeCard({ id: "c", title: "Three", city: "Accra", category: "music", startsAt: "2026-12-14T19:00:00.000Z", href: "/e/three" }),
      homeCard({ id: "far", title: "Later", city: "Accra", category: "music", startsAt: later, href: "/e/later" }),
      homeCard({ id: "other-city", title: "Kumasi", city: "Kumasi", category: "music", startsAt: soon, href: "/e/kumasi" }),
      homeCard({ id: "other-type", title: "Food", city: "Accra", category: "food", startsAt: soon, href: "/e/food" }),
      homeCard({ id: "host-past", title: "Host past", city: "Tema", category: "talk", startsAt: "2026-12-01T19:00:00.000Z", href: "/e/host-past" }),
      homeCard({ id: "host-soon", title: "Host soon", city: "Tema", category: "talk", startsAt: soon, href: "/e/host-soon" }),
      homeCard({ id: "host-far", title: "Host later", city: "Tema", category: "talk", startsAt: later, href: "/e/host-far" }),
    ];
    const hosts = {
      self: "Accra Collective",
      "host-past": "Accra Collective",
      "host-soon": "Accra Collective",
      "host-far": "Accra Collective",
      one: "Same Host",
      two: "Same Host",
      three: "Same Host",
    };
    const rows = selectRelated({ slug: "self", hostName: "Accra Collective" }, catalog, now, hosts);
    expect(rows.hostTitle).toBe("More from Accra Collective");
    expect(rows.likeTitle).toBe("More like this in Accra");
    expect(rows.host.map((item) => item.title)).toEqual(["Host soon", "Host later"]);
    expect(rows.like.map((item) => item.title)).toEqual(["One", "Two"]);
    expect(rows.like[1]?.featured).toBe(true);
    expect(rows.like.filter((item) => item.featured)).toHaveLength(1);
    expect(rows.like.some((item) => item.title === "Later" || item.title === "Kumasi" || item.title === "Food")).toBe(false);
  });
});
