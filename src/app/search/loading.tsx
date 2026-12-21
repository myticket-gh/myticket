import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { ListingScreen } from "@/components/discover/ListingScreen";
import "@/styles/home.css";
import "@/styles/discover.css";

export default function SearchLoading() {
  return (
    <DiscoverShell>
      <ListingScreen mode="skeleton" preview={false} />
    </DiscoverShell>
  );
}
