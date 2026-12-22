import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function SearchLoading() {
  return (
    <DiscoverShell>
      <BrowseScreen title="Search events" query={emptyBrowseQuery()} events={[]} path="/search" showSearch skeleton />
    </DiscoverShell>
  );
}
