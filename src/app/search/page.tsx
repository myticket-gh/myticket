import type { Metadata } from "next";

import { BrowseScreen } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { parseBrowseQuery, sortBrowseEvents } from "@/components/discover/browse-query";
import { HomeScreen } from "@/components/home/HomeScreen";
import { filterDiscover, listingCatalog } from "@/lib/discover/catalog";
import { isDiscoverListing } from "@/lib/discover/query";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl } from "@/lib/nav/public-links";
import "@/styles/home.css";
import "@/styles/discover.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function requestedCity(value: string | string[] | undefined): CityId | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return cityFromUrl(raw ? `?city=${encodeURIComponent(raw)}` : "") ?? undefined;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  if (!isDiscoverListing(params)) {
    const city = requestedCity(params.city) ?? "Accra";
    return { title: `What’s on in ${city}` };
  }
  const query = parseBrowseQuery(params, { defaultCity: "Accra" });
  if (query.q) return { title: `Search · ${query.q}` };
  return { title: "Search events", description: "Search and filter upcoming events on My Ticket." };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  if (!isDiscoverListing(params)) {
    return <HomeScreen home={buildHome(new Date(), requestedCity(params.city))} signedIn={false} />;
  }

  const now = new Date();
  const query = parseBrowseQuery(params, { defaultCity: "Accra" });
  const events = sortBrowseEvents(filterDiscover(listingCatalog(now), query, now), query.sort);
  const title = query.q ? `Results for “${query.q}”` : "Search events";

  return (
    <DiscoverShell query={query.q}>
      <BrowseScreen title={title} query={query} events={events} path="/search" showSearch showSort />
    </DiscoverShell>
  );
}
