import { isCheckoutPreview, type CheckoutPreviewId } from "@/lib/checkout/pay-ui";
import type { PublicEvent, PublicTier } from "@/lib/events/types";

export type TierWindow = "upcoming" | "ended";

export type PreviewHold = {
  holdId: string;
  orderId: string;
  expiresAt: string;
  tierId: string;
  tierName: string;
  buyerTotalPesewas: number;
};

export type EventPreview = {
  waitlist?: "offer" | "joined";
  salesHeld?: boolean;
  salesEnded?: boolean;
  tierWindows?: Record<string, TierWindow>;
  startCheckout?: boolean;
  checkout?: CheckoutPreviewId;
  report?: "open" | "sent" | "blocked";
  hold?: PreviewHold;
  lineup?: { name: string; role: string; time: string }[];
  notes?: { label: string; value: string }[];
};

export const G1_STATES = [
  ["b1", "Event page"],
  ["b1s", "Event page, scrolled"],
  ["b1-free", "Free event"],
  ["b1-readonly", "Tickets not on sale yet"],
  ["b1h", "Tickets still held"],
  ["b2", "Add to calendar"],
  ["b3", "Share"],
  ["b5", "Sold out, join the waitlist"],
  ["b6", "On the waitlist"],
  ["b8", "Report an event"],
  ["b9", "Report sent"],
  ["b9-block", "Report sent, blocked on this device"],
  ["ev1", "Sales ended"],
  ["ev2", "Event ended"],
  ["ev3", "Cancelled"],
  ["ev4", "Postponed"],
  ["ev5", "Private link"],
  ["ev6", "Not found"],
  ["sp1", "Sales paused"],
  ["sp1-held", "Sales on hold"],
  ["sk2", "Loading"],
  ["s03", "Choose tickets"],
  ["s03-windows", "Tier not on sale yet, or sale ended"],
  ["s03m", "Weekend pass or a day pass"],
  ["n09", "Free ticket"],
] as const;

export type G1StateId = (typeof G1_STATES)[number][0];

const FUTURE_START = "2027-06-18T19:00:00.000Z";
const FUTURE_END = "2027-06-18T23:00:00.000Z";
const PAST_START = "2026-01-10T19:00:00.000Z";
const PAST_END = "2026-01-10T23:00:00.000Z";

function tier(id: string, name: string, pricePesewas: number, admitsCount: number, remaining: number): PublicTier {
  return { id, name, pricePesewas, admitsCount, remaining };
}

function event(partial: Partial<PublicEvent> & Pick<PublicEvent, "slug" | "title">): PublicEvent {
  return {
    id: `preview-${partial.slug}`,
    venue: "Pavilion, Accra",
    description: "An evening of live music in Accra.",
    startsAt: FUTURE_START,
    endsAt: FUTURE_END,
    hostName: "Accra Collective",
    posterUrl: "/home/posters/p03.jpg",
    isExample: false,
    status: "published",
    privateLocked: false,
    capBlocked: false,
    whatsappSales: false,
    tiers: [tier("general", "General", 10000, 1, 40), tier("regular", "Regular", 25000, 1, 20)],
    ...partial,
  };
}

export type PreviewView =
  | { kind: "event"; event: PublicEvent; preview?: EventPreview }
  | { kind: "skeleton" }
  | { kind: "missing" };

export function previewView(state: string, now = Date.now()): PreviewView | null {
  switch (state) {
    case "b1":
    case "b1s":
    case "b2":
    case "b3":
      return { kind: "event", event: event({ slug: "harbour-highlife", title: "Harbour Highlife", whatsappSales: true }) };
    case "b1-free":
    case "n09":
      return {
        kind: "event",
        event: event({
          slug: "listening-hour",
          title: "Listening Hour",
          description: "An afternoon listening session.",
          posterUrl: "/home/posters/p18.jpg",
          tiers: [tier("free", "Free entry", 0, 1, 80)],
        }),
        preview: state === "n09" ? { startCheckout: true } : undefined,
      };
    case "b1-readonly":
      return {
        kind: "event",
        event: event({
          slug: "detty-december-block-party",
          title: "Detty December Block Party",
          description: "",
          hostName: "",
          posterUrl: "/home/posters/p01.jpg",
          displayOnly: true,
          listPricePesewas: 25000,
          listFrom: true,
          tiers: [],
        }),
      };
    case "b1h":
      return {
        kind: "event",
        event: event({ slug: "harbour-highlife", title: "Harbour Highlife" }),
        preview: {
          hold: {
            holdId: "hold-preview",
            orderId: "order-preview",
            expiresAt: new Date(now + 8 * 60 * 1000).toISOString(),
            tierId: "general",
            tierName: "General",
            buyerTotalPesewas: 10964,
          },
        },
      };
    case "b5":
      return {
        kind: "event",
        event: event({
          slug: "sold-out-night",
          title: "Sold Out Night",
          tiers: [tier("general", "General", 15000, 1, 0)],
        }),
        preview: { waitlist: "offer" },
      };
    case "b6":
      return {
        kind: "event",
        event: event({
          slug: "sold-out-night",
          title: "Sold Out Night",
          tiers: [tier("general", "General", 15000, 1, 0)],
        }),
        preview: { waitlist: "joined" },
      };
    case "b8":
      return { kind: "event", event: event({ slug: "harbour-highlife", title: "Harbour Highlife" }), preview: { report: "open" } };
    case "b9":
      return { kind: "event", event: event({ slug: "harbour-highlife", title: "Harbour Highlife" }), preview: { report: "sent" } };
    case "b9-block":
      return { kind: "event", event: event({ slug: "harbour-highlife", title: "Harbour Highlife" }), preview: { report: "blocked" } };
    case "ev1":
      return {
        kind: "event",
        event: event({ slug: "sales-closed", title: "Garden Session" }),
        preview: { salesEnded: true },
      };
    case "ev2":
      return {
        kind: "event",
        event: event({
          slug: "night-that-ended",
          title: "Jamestown Night",
          startsAt: PAST_START,
          endsAt: PAST_END,
          status: "ended",
        }),
      };
    case "ev3":
      return {
        kind: "event",
        event: event({ slug: "cancelled-show", title: "Cancelled Show", status: "cancelled" }),
      };
    case "ev4":
      return {
        kind: "event",
        event: event({ slug: "moved-show", title: "Moved Show", postponed: true }),
      };
    case "ev5":
      return { kind: "event", event: event({ slug: "private-show", title: "Private Show", privateLocked: true, tiers: [] }) };
    case "ev6":
      return { kind: "missing" };
    case "sp1":
      return { kind: "event", event: event({ slug: "paused-show", title: "Paused Show", capBlocked: true }) };
    case "sp1-held":
      return {
        kind: "event",
        event: event({ slug: "held-show", title: "Held Show" }),
        preview: { salesHeld: true },
      };
    case "sk2":
      return { kind: "skeleton" };
    case "s03":
      return {
        kind: "event",
        event: event({
          slug: "harbour-highlife",
          title: "Harbour Highlife",
          tiers: [
            tier("general", "General", 10000, 1, 40),
            tier("regular", "Regular", 25000, 1, 20),
            tier("crew", "Crew of 4", 90000, 4, 10),
          ],
        }),
        preview: { startCheckout: true },
      };
    case "s03-windows":
      return {
        kind: "event",
        event: event({
          slug: "windowed-show",
          title: "Windowed Show",
          tiers: [
            tier("early", "Early bird", 8000, 1, 10),
            tier("general", "General", 12000, 1, 20),
            tier("door", "Door", 15000, 1, 10),
          ],
        }),
        preview: { startCheckout: true, tierWindows: { early: "ended", door: "upcoming" } },
      };
    case "s03m":
      return {
        kind: "event",
        event: event({
          slug: "accra-weekend",
          title: "Accra Weekend",
          description: "Three days by the beach. A weekend pass covers every day.",
          tiers: [
            tier("weekend", "Weekend pass", 45000, 1, 30),
            tier("friday", "Friday", 18000, 1, 40),
            tier("saturday", "Saturday", 20000, 1, 40),
            tier("sunday", "Sunday", 15000, 1, 40),
          ],
        }),
        preview: { startCheckout: true },
      };
    default:
      if (isCheckoutPreview(state)) {
        return {
          kind: "event",
          event: event({ slug: "harbour-highlife", title: "Harbour Highlife" }),
          preview: { startCheckout: true, checkout: state },
        };
      }
      return null;
  }
}
