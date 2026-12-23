import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function EventsLoading() {
  return (
    <div className="hm-root">
      <BrowseScreen title="All events" query={emptyBrowseQuery()} events={[]} path="/events" skeleton />
    </div>
  );
}
