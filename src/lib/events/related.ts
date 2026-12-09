import { loadExampleEvents, type HomeEvent } from "@/lib/events/home";

type RelatedCard = {
  href: string;
  title: string;
  when: string;
  venue: string;
  pesewas: number;
  poster?: string | null;
};

/** Hosts already published on the fixed set. No other organiser is invented. */
const FIXED_HOST: Record<string, string> = {
  "example-highlife": "Accra Collective",
  "example-listening": "Accra Collective",
};

function slugOf(href: string | null): string {
  if (!href) return "";
  const parts = href.split("/");
  return parts[parts.length - 1] ?? "";
}

function toRelated(item: HomeEvent): RelatedCard {
  return {
    href: item.href ?? "/",
    title: item.title,
    when: item.whenLabel,
    venue: item.venue,
    pesewas: item.pricePesewas,
    poster: item.poster,
  };
}

export function relatedRows(
  event: { slug: string; hostName: string },
  now = new Date(),
): { host: RelatedCard[]; like: RelatedCard[] } {
  const events = loadExampleEvents(now);
  const all = events.filter((item) => item.href && slugOf(item.href) !== event.slug);
  const self = events.find((item) => slugOf(item.href) === event.slug);
  const likeSource = self ? all.filter((item) => item.category === self.category) : all;
  const like = (likeSource.length > 0 ? likeSource : all).slice(0, 6).map(toRelated);
  const hostName = event.hostName.trim();
  const host = hostName
    ? all
        .filter((item) => FIXED_HOST[slugOf(item.href)] === hostName)
        .slice(0, 4)
        .map(toRelated)
    : [];
  return { host, like };
}
