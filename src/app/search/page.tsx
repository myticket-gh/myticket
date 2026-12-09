import type { Metadata } from "next";
import Link from "next/link";

import { HomeScreen } from "@/components/home/HomeScreen";
import { StatusScreen } from "@/components/status/StatusScreen";
import { buildHome } from "@/lib/events/home";
import { missingQueryLine } from "@/lib/nav/public-links";
import "@/styles/home.css";

export const dynamic = "force-dynamic";

type SearchParams = { q?: string | string[] };

function firstQuery(params: SearchParams): string {
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  return raw?.trim() ?? "";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const query = firstQuery(await searchParams);
  return { title: query ? "Page not found" : "What’s on in Accra" };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = firstQuery(await searchParams);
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
  return <HomeScreen home={buildHome(new Date())} signedIn={false} />;
}
