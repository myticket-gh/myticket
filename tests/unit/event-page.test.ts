import { describe, expect, it, vi } from "vitest";

import { checkoutMessage } from "@/lib/checkout/copy";
import { eventIcs, googleCalendarHref } from "@/lib/events/calendar";
import { displayEventFromSeed } from "@/lib/events/display";
import { HOMEPAGE_SLUGS, homepageSlug } from "@/lib/events/slugs";
import { loadPublicEvent } from "@/lib/events/load";
import { blockReason, buyEnabled, buyLabel } from "@/lib/events/page-state";
import { ghanaWhen } from "@/lib/events/when";
import { ticketQuantityCap } from "@/lib/ui/quantity";
import type { PublicEvent } from "@/lib/events/types";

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
