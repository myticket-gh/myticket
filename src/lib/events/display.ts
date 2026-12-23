import { allInPesewas } from "@/lib/discover/format";
import { seedHomeEvent } from "@/lib/events/home";
import { homepageSeedId } from "@/lib/events/slugs";
import type { PublicEvent } from "@/lib/events/types";

/** Read-only page for a homepage seed the database does not sell yet. */
export function displayEventFromSeed(slug: string, now = new Date()): PublicEvent | null {
  const id = homepageSeedId(slug);
  if (!id) return null;
  const home = seedHomeEvent(id, now);
  if (!home) return null;
  const start = new Date(home.startsAt);
  return {
    id: `display-${home.id}`,
    slug,
    title: home.title,
    venue: home.venue,
    description: "",
    startsAt: home.startsAt,
    endsAt: new Date(start.getTime() + 3 * 60 * 60 * 1000).toISOString(),
    hostName: "",
    posterUrl: home.poster ?? "",
    isExample: false,
    status: "published",
    privateLocked: false,
    capBlocked: false,
    whatsappSales: false,
    displayOnly: true,
    listPricePesewas: allInPesewas(home.pricePesewas),
    listFrom: home.fromPrice,
    tiers: [],
  };
}
