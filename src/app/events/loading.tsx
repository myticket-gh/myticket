import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function EventsLoading() {
  return (
    <DiscoverShell>
      <BrowseScreen title="All events" query={emptyBrowseQuery()} events={[]} path="/events" skeleton />
    </DiscoverShell>
  );
}
