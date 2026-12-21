import type { CategoryId, CityId } from "@/lib/events/home";

export type PosterTone = "ink" | "gold" | "forest";

export type PosterSpot = "bl";

export type PosterArt = {
  tone: PosterTone;
  lines: string[];
  spot?: PosterSpot;
};

export type DiscoverEvent = {
  id: string;
  title: string;
  venue: string;
  city: CityId | string;
  category: CategoryId | string;
  categoryName: string;
  host: string;
  whenLabel: string;
  priceLabel: string;
  pricePesewas: number;
  featured: boolean;
  soldOut: boolean;
  href: string;
  startsAt: string;
  posterSrc: string | null;
  art: PosterArt | null;
};

export type DiscoverWhen = "any" | "today" | "weekend" | "next30" | "date";

export type DiscoverPrice = "any" | "free" | "paid" | "under-100";

export type DiscoverQuery = {
  q: string;
  city: CityId | "any";
  category: CategoryId | "any";
  when: DiscoverWhen;
  date: string;
  price: DiscoverPrice;
};

export type HostProfile = {
  slug: string;
  name: string;
  initial: string;
  place: string;
  since: string;
  bio: string;
  verified: boolean;
  handle: string;
  upcoming: DiscoverEvent[];
  past: DiscoverEvent[];
};
