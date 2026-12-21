import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { HostScreen } from "@/components/discover/HostScreen";
import { ListingScreen } from "@/components/discover/ListingScreen";
import { CATEGORY_EVENTS, KASA_HOST, OFFLINE_EVENTS, SEARCH_EVENTS, type DiscoverFrame } from "@/lib/discover/sample";
import type { DiscoverQuery } from "@/lib/discover/types";
import "@/styles/home.css";
import "@/styles/discover.css";

const CATEGORY_QUERY: DiscoverQuery = {
  q: "",
  city: "Accra",
  category: "music",
  when: "weekend",
  date: "",
  price: "any",
};

const RESULTS_QUERY: DiscoverQuery = {
  q: "afrobeats",
  city: "Accra",
  category: "music",
  when: "any",
  date: "",
  price: "any",
};

const EMPTY_QUERY: DiscoverQuery = {
  q: "jazz brunch",
  city: "Takoradi",
  category: "any",
  when: "weekend",
  date: "",
  price: "any",
};

export function DiscoverPreview({ id }: { id: DiscoverFrame }) {
  return (
    <DiscoverShell query={id === "sr1" ? "afrobeats" : id === "sr2" ? "jazz brunch" : ""} preview>
      {screen(id)}
    </DiscoverShell>
  );
}

function screen(id: DiscoverFrame) {
  if (id === "b10") return <HostScreen host={KASA_HOST} preview />;
  if (id === "b11") {
    return (
      <ListingScreen
        mode="category"
        preview
        query={CATEGORY_QUERY}
        events={CATEGORY_EVENTS}
        title="Music in Accra"
        subtitle="This weekend · 14 events"
      />
    );
  }
  if (id === "sr1") return <ListingScreen mode="results" preview query={RESULTS_QUERY} events={SEARCH_EVENTS} />;
  if (id === "sr2") return <ListingScreen mode="empty" preview query={EMPTY_QUERY} />;
  if (id === "nw1") {
    return (
      <ListingScreen
        mode="offline"
        preview
        events={OFFLINE_EVENTS}
        note="Showing events from 2:14 PM. Prices and availability may have changed. Prices include all fees. No surprises at checkout."
      />
    );
  }
  if (id === "sk1") return <ListingScreen mode="skeleton" preview />;
  const unreachable: never = id;
  return unreachable;
}
