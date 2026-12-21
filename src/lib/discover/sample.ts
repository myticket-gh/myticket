import type { DiscoverEvent, HostProfile, PosterArt } from "@/lib/discover/types";

function art(tone: PosterArt["tone"], lines: string[], spot?: PosterArt["spot"]): PosterArt {
  return spot ? { tone, lines, spot } : { tone, lines };
}

function event(
  partial: Omit<DiscoverEvent, "posterSrc" | "categoryName" | "host" | "startsAt" | "category" | "city"> & {
    categoryName?: string;
    host?: string;
  },
): DiscoverEvent {
  return {
    categoryName: partial.categoryName ?? "Music",
    host: partial.host ?? "Kasa Collective",
    startsAt: "2026-12-19T16:00:00.000Z",
    category: "music",
    city: "Accra",
    posterSrc: null,
    ...partial,
  };
}

export const KASA_UPCOMING: DiscoverEvent[] = [
  event({
    id: "sunset",
    title: "Accra Sunset Sessions",
    venue: "Skybar 25",
    whenLabel: "SAT 19 DEC · 4 PM",
    priceLabel: "GH¢\u00a0271.80",
    pricePesewas: 27180,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["SUN", "SET"]),
  }),
  event({
    id: "nye",
    title: "Rooftop New Year",
    venue: "Skybar 25",
    whenLabel: "THU 31 DEC · 9 PM",
    priceLabel: "GH¢\u00a0433.96",
    pricePesewas: 43396,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("gold", ["NYE"]),
  }),
];

const PAST_TITLES = [
  "Harbour Lights",
  "Osu After Dark",
  "Sunday Highlife",
  "Labone Sessions",
  "Cantonments Social",
  "Ridge Garden Set",
  "Airport Jazz Hour",
  "Tema Night Market",
  "Kumasi Roadshow",
  "Takoradi Sunset",
] as const;

export const KASA_PAST: DiscoverEvent[] = PAST_TITLES.map((title, index) =>
  event({
    id: `past-${index + 1}`,
    title,
    venue: "Skybar 25",
    whenLabel: "SAT 8 NOV · 8 PM",
    priceLabel: "GH¢\u00a0163.69",
    pricePesewas: 16369,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art(index % 2 === 0 ? "ink" : "gold", ["PAST"]),
  }),
);

export const KASA_HOST: HostProfile = {
  slug: "kasa-collective",
  name: "Kasa Collective",
  initial: "K",
  place: "Accra",
  since: "2024",
  bio: "Rooftop sundowners, Afro-house and good people.\nAccra, every other Saturday.",
  verified: true,
  handle: "@kasa.collective",
  upcoming: KASA_UPCOMING,
  past: KASA_PAST,
};

export const CATEGORY_EVENTS: DiscoverEvent[] = [
  event({
    id: "sunset-cat",
    title: "Accra Sunset Sessions",
    venue: "Skybar 25, Cantonments",
    whenLabel: "SAT 19 DEC · 4 PM",
    priceLabel: "GH¢\u00a0271.80",
    pricePesewas: 27180,
    featured: true,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["SUN", "SET"]),
  }),
  event({
    id: "highlife",
    title: "Highlife Thursdays",
    venue: "+233 Jazz Bar",
    whenLabel: "THU 3 DEC · 8 PM",
    priceLabel: "GH¢\u00a055.58",
    pricePesewas: 5558,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["HIGH", "LIFE"], "bl"),
  }),
  event({
    id: "carols",
    title: "Carols by Candlelight",
    venue: "Ridge Church",
    whenLabel: "SUN 20 DEC · 6 PM",
    priceLabel: "Free",
    pricePesewas: 0,
    featured: false,
    soldOut: false,
    href: "/e/example-listening",
    art: art("forest", ["CAROLS"]),
  }),
  event({
    id: "brunch",
    title: "Afrobeats Brunch",
    venue: "Osu",
    whenLabel: "SUN 6 DEC · 11 AM",
    priceLabel: "GH¢\u00a088.02",
    pricePesewas: 8802,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("gold", ["AFRO"]),
  }),
  event({
    id: "amapiano",
    title: "Amapiano Night",
    venue: "Labone",
    whenLabel: "SAT 5 DEC · 9 PM",
    priceLabel: "GH¢\u00a0109.64",
    pricePesewas: 10964,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["AMA", "PIANO"]),
  }),
  event({
    id: "jam",
    title: "Boxing Day Jam",
    venue: "Polo Beach Club",
    whenLabel: "SAT 26 DEC · 2 PM",
    priceLabel: "Sold out",
    pricePesewas: 0,
    featured: false,
    soldOut: true,
    href: "/e/example-highlife",
    art: art("ink", ["JAM"], "bl"),
  }),
];

export const SEARCH_EVENTS: DiscoverEvent[] = [
  event({
    id: "afro-rooftop",
    title: "Afrobeats Rooftop Party",
    venue: "Skybar 25, Cantonments",
    whenLabel: "SAT 5 DEC · 9 PM",
    priceLabel: "GH¢\u00a0163.69",
    pricePesewas: 16369,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["AFRO", "BEATS"]),
  }),
  event({
    id: "detty",
    title: "Detty December Live",
    venue: "Accra Sports Stadium",
    whenLabel: "SAT 26 DEC · 8 PM",
    priceLabel: "GH¢\u00a0325.85",
    pricePesewas: 32585,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("gold", ["DETTY", "DEC"]),
  }),
  event({
    id: "warmup",
    title: "Afro Nation Warm-up",
    venue: "Labadi Beach Hotel",
    whenLabel: "FRI 11 DEC · 10 PM",
    priceLabel: "GH¢\u00a0217.75",
    pricePesewas: 21775,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("forest", ["AFRO"]),
  }),
  event({
    id: "dance",
    title: "Afrobeats Dance Class",
    venue: "Osu Community Centre",
    whenLabel: "SUN 13 DEC · 4 PM",
    priceLabel: "Free",
    pricePesewas: 0,
    featured: false,
    soldOut: false,
    href: "/e/example-listening",
    art: art("ink", ["FREE"], "bl"),
  }),
];

export const OFFLINE_EVENTS: DiscoverEvent[] = [
  event({
    id: "sunset-off",
    title: "Accra Sunset Sessions",
    venue: "Skybar 25",
    whenLabel: "SAT 19 DEC · 4 PM",
    priceLabel: "GH¢\u00a0271.80",
    pricePesewas: 27180,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("ink", ["SUN", "SET"]),
  }),
  event({
    id: "comedy-off",
    title: "Laugh Out Loud Accra",
    venue: "National Theatre",
    whenLabel: "SAT 5 DEC · 8 PM",
    priceLabel: "GH¢\u00a0131.26",
    pricePesewas: 13126,
    featured: false,
    soldOut: false,
    href: "/e/example-highlife",
    art: art("gold", ["COMEDY"]),
    categoryName: "Comedy",
  }),
  event({
    id: "carols-off",
    title: "Carols by Candlelight",
    venue: "Ridge Church",
    whenLabel: "SUN 20 DEC · 6 PM",
    priceLabel: "Free",
    pricePesewas: 0,
    featured: false,
    soldOut: false,
    href: "/e/example-listening",
    art: art("forest", ["CAROLS"]),
  }),
];

export const DISCOVER_FRAMES = ["b10", "b11", "sr1", "sr2", "nw1", "sk1"] as const;

export type DiscoverFrame = (typeof DISCOVER_FRAMES)[number];

export function isDiscoverFrame(id: string): id is DiscoverFrame {
  return (DISCOVER_FRAMES as readonly string[]).includes(id);
}

/** Phone ids and the matching `-dt` desktop ids. */
export function discoverFrameId(id: string): DiscoverFrame | null {
  const base = id.endsWith("-dt") ? id.slice(0, -3) : id;
  return isDiscoverFrame(base) ? base : null;
}
