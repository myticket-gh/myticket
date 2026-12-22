import type { Metadata } from "next";

import { BrowseScreen } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { parseBrowseQuery, sortBrowseEvents } from "@/components/discover/browse-query";
import { filterDiscover, listingCatalog } from "@/lib/discover/catalog";
import "@/styles/home.css";
import "@/styles/discover.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "All events",
    description: "Browse every upcoming event on My Ticket. Filter by date, price, city, and category.",
  };
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const now = new Date();
  const query = parseBrowseQuery(params, { defaultCity: "any" });
  const events = sortBrowseEvents(filterDiscover(listingCatalog(now), query, now), query.sort);

  return (
    <DiscoverShell query={query.q}>
      <BrowseScreen title="All events" query={query} events={events} path="/events" showSort />
    </DiscoverShell>
  );
}
