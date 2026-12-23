import { BrowseScreen, emptyBrowseQuery } from "@/components/discover/BrowseScreen";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function CategoryLoading() {
  return (
    <div className="hm-root">
      <BrowseScreen
        title="Events"
        query={emptyBrowseQuery()}
        events={[]}
        path="/category/events"
        lockCategory
        showCategory={false}
        skeleton
      />
    </div>
  );
}
