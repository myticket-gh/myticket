import { PlacementScreen } from "@/components/featured/FeaturedScreens";
import { asPlacement, loadFeaturedEvent } from "@/lib/featured/page";

export default async function FeaturedPlacementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ placement?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, view } = await loadFeaturedEvent(id);
  return (
    <PlacementScreen
      event={view}
      placement={asPlacement(query.placement)}
      nextHref={`/organizer/events/${event.id}/featured/preview`}
      backHref={`/organizer/events/${event.id}`}
    />
  );
}
