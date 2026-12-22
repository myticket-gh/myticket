import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import { DiscoverShell } from "@/components/discover/DiscoverShell";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function CategoryLoading() {
  return (
    <DiscoverShell>
      <BrowseScreen
        title="Events"
        query={emptyBrowseQuery()}
        events={[]}
        path="/category/events"
        lockCategory
        showCategory={false}
        skeleton
      />
    </DiscoverShell>
  );
}
