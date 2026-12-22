import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BrowseScreen } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { categoryFromSlug, parseBrowseQuery, sortBrowseEvents } from "@/components/discover/browse-query";
import { filterDiscover, listingCatalog } from "@/lib/discover/catalog";
import "@/styles/home.css";
import "@/styles/discover.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = categoryFromSlug(slug);
  if (!category) notFound();
  return {
    title: `${category.name} events`,
    description: `Browse ${category.name} events on My Ticket. Filter by date and city.`,
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = categoryFromSlug(slug);
  if (!category) notFound();

  const raw = await searchParams;
  const now = new Date();
  const query = parseBrowseQuery(raw, { defaultCity: "any", lockCategory: category.id });
  const events = sortBrowseEvents(filterDiscover(listingCatalog(now), query, now), query.sort);

  return (
    <DiscoverShell>
      <BrowseScreen
        title={category.name}
        query={query}
        events={events}
        path={`/category/${category.id}`}
        lockCategory
        showCategory={false}
      />
    </DiscoverShell>
  );
}
