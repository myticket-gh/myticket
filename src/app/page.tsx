import type { Metadata, Viewport } from "next";

import { HomeScreen } from "@/components/home/HomeScreen";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl } from "@/lib/nav/public-links";
import "@/styles/home.css";

export const dynamic = "force-dynamic";

type Search = { city?: string | string[] };

function requestedCity(value: string | string[] | undefined): CityId | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return cityFromUrl(raw ? `?city=${encodeURIComponent(raw)}` : "") ?? undefined;
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const city = requestedCity((await searchParams).city) ?? "Accra";
  return { title: `What’s on in ${city}` };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7F7" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default async function HomePage({ searchParams }: { searchParams: Promise<Search> }) {
  const city = requestedCity((await searchParams).city);
  return <HomeScreen home={buildHome(new Date(), city)} signedIn={false} />;
}
