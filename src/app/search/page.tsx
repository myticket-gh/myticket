import type { Metadata } from "next";
import Link from "next/link";

import { HomeScreen } from "@/components/home/HomeScreen";
import { StatusScreen } from "@/components/status/StatusScreen";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl, missingQueryLine } from "@/lib/nav/public-links";
import "@/styles/home.css";

export const dynamic = "force-dynamic";

type SearchParams = { q?: string | string[]; city?: string | string[] };

function requestedCity(value: string | string[] | undefined): CityId | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return cityFromUrl(raw ? `?city=${encodeURIComponent(raw)}` : "") ?? undefined;
}

function firstQuery(params: SearchParams): string {
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  return raw?.trim() ?? "";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const query = firstQuery(params);
  const city = requestedCity(params.city) ?? "Accra";
  return { title: query ? "Page not found" : `What’s on in ${city}` };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = firstQuery(params);
  if (query) {
    return (
      <StatusScreen
        heading="Page not found"
        line={missingQueryLine(query)}
        actions={
          <>
            <Link className="hm-btn" href="/">
              Go to homepage
            </Link>
            <Link className="hm-btn hm-btn-soft" href="/#events">
              Explore events
            </Link>
          </>
        }
      />
    );
  }
  return <HomeScreen home={buildHome(new Date(), requestedCity(params.city))} signedIn={false} />;
}
