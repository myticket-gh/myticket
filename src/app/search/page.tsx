import type { Metadata } from "next";

import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { ListingScreen, categoryTitle } from "@/components/discover/ListingScreen";
import { HomeScreen } from "@/components/home/HomeScreen";
import { filterDiscover, listingCatalog } from "@/lib/discover/catalog";
import { isDiscoverListing, parseDiscoverQuery } from "@/lib/discover/query";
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
  const query = parseDiscoverQuery(params);
  if (query.q) return { title: `Search · ${query.q}` };
  return { title: categoryTitle(query) };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  if (!isDiscoverListing(params)) {
    return <HomeScreen home={buildHome(new Date(), requestedCity(params.city))} signedIn={false} />;
  }

  const now = new Date();
  const query = parseDiscoverQuery(params);
  const events = filterDiscover(listingCatalog(now), query, now);
  const categoryOnly = !query.q && query.category !== "any";
  const mode = events.length === 0 ? "empty" : categoryOnly ? "category" : "results";
  const when =
    query.when === "weekend" ? "This weekend" : query.when === "today" ? "Today" : query.when === "next30" ? "Next 30 days" : "Any date";

  return (
    <DiscoverShell query={query.q}>
      <ListingScreen
        mode={mode}
        preview={false}
        query={query}
        events={events}
        title={categoryOnly ? categoryTitle(query) : undefined}
        subtitle={categoryOnly ? `${when} · ${events.length} ${events.length === 1 ? "event" : "events"}` : undefined}
      />
    </DiscoverShell>
  );
}
