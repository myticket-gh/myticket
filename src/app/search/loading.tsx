import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function SearchLoading() {
  return (
    <div className="hm-root">
      <BrowseScreen title="Search events" query={emptyBrowseQuery()} events={[]} path="/search" showSearch skeleton />
    </div>
  );
}
