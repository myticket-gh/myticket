import { allInPesewas } from "@/lib/discover/format";
import { loadExampleEvents, type CategoryId, type HomeEvent } from "@/lib/events/home";

export type RelatedCard = {
  href: string;
  title: string;
  when: string;
  venue: string;
  pesewas: number;
  poster?: string | null;
  /** The one labelled Featured card, only when the fixed set marks that event featured. */
  featured: boolean;
};

export type RelatedRows = {
  hostTitle: string;
  likeTitle: string;
  likeNote: string;
  host: RelatedCard[];
  like: RelatedCard[];
};

/** Hosts already published on the fixed set. No other organiser is invented. */
const FIXED_HOST: Record<string, string> = {
  "example-highlife": "Accra Collective",
  "example-listening": "Accra Collective",
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function slugOf(href: string | null): string {
  if (!href) return "";
  const parts = href.split("/");
  return parts[parts.length - 1] ?? "";
}

function toRelated(item: HomeEvent, featured: boolean): RelatedCard {
  return {
    href: item.href ?? "/",
    title: item.title,
    when: item.whenLabel,
    venue: item.venue,
    pesewas: allInPesewas(item.pricePesewas),
    poster: item.poster,
    featured,
  };
}

function startsAt(item: HomeEvent): number {
  return new Date(item.startsAt).getTime();
}

/** Upcoming means not yet started. "More from" is not limited to 30 days. */
function isUpcoming(item: HomeEvent, now: Date): boolean {
  const start = startsAt(item);
  return Number.isFinite(start) && start >= now.getTime();
}

function inNext30Days(item: HomeEvent, now: Date): boolean {
  const start = startsAt(item);
  return start >= now.getTime() && start <= now.getTime() + THIRTY_DAYS_MS;
}

/** Put the single featured event in slot 2 when the row has room. */
function placeFeatured(events: HomeEvent[]): { events: HomeEvent[]; featuredId: string | null } {
  const index = events.findIndex((item) => item.featured);
  if (index < 0) return { events, featuredId: null };
  if (events.length < 2) return { events, featuredId: events[0]?.id ?? null };
  if (index === 1) return { events, featuredId: events[1]?.id ?? null };
  const next = events.slice();
  const [card] = next.splice(index, 1);
  if (!card) return { events, featuredId: null };
  next.splice(1, 0, card);
  return { events: next, featuredId: card.id };
}

export function selectRelated(
  event: { slug: string; hostName: string },
  catalog: HomeEvent[],
  now: Date,
  hostBySlug: Record<string, string> = FIXED_HOST,
): RelatedRows {
  const listed = catalog.filter((item) => item.href);
  const upcoming = listed.filter((item) => isUpcoming(item, now));
  const within30 = upcoming.filter((item) => inNext30Days(item, now));
  const self = listed.find((item) => slugOf(item.href) === event.slug);
  const hostName = event.hostName.trim();
  const hostSource = hostName
    ? upcoming
        .filter((item) => slugOf(item.href) !== event.slug && hostBySlug[slugOf(item.href)] === hostName)
        .slice(0, 4)
    : [];
  const likeSource = self
    ? within30.filter(
        (item) => slugOf(item.href) !== event.slug && item.city === self.city && item.category === self.category,
      )
    : [];
  const perHost = new Map<string, number>();
  const likePicked: HomeEvent[] = [];
  for (const item of likeSource) {
    const slug = slugOf(item.href);
    const organiser = hostBySlug[slug] ?? item.id;
    const seen = perHost.get(organiser) ?? 0;
    if (seen >= 2) continue;
    perHost.set(organiser, seen + 1);
    likePicked.push(item);
    if (likePicked.length === 6) break;
  }
  const placed = placeFeatured(likePicked);
  return {
    hostTitle: hostName ? `More from ${hostName}` : "",
    likeTitle: self ? `More like this in ${self.city}` : "",
    likeNote: self ? `${categoryLabel(self.category)} · next 30 days` : "",
    host: hostSource.map((item) => toRelated(item, false)),
    like: placed.events.map((item) => toRelated(item, item.id === placed.featuredId)),
  };
}

function categoryLabel(id: CategoryId): string {
  switch (id) {
    case "music":
      return "Music";
    case "nightlife":
      return "Nightlife";
    case "food":
      return "Food & drink";
    case "art":
      return "Arts & culture";
    case "comedy":
      return "Comedy";
    case "church":
      return "Church & gospel";
    case "talk":
      return "Conferences";
    case "sport":
      return "Sports & fitness";
    case "family":
      return "Family";
    default: {
      const unreachable: never = id;
      return unreachable;
    }
  }
}

export function relatedRows(event: { slug: string; hostName: string }, now = new Date()): RelatedRows {
  return selectRelated(event, loadExampleEvents(now), now);
}
