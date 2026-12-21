import { DatesScreen } from "@/components/featured/FeaturedScreens";
import { asPlacement, loadFeaturedEvent } from "@/lib/featured/page";

export default async function FeaturedDatesPage({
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
    <DatesScreen
      event={view}
      placement={asPlacement(query.placement)}
      backHref={`/organizer/events/${event.id}/featured/preview?placement=${asPlacement(query.placement)}`}
    />
  );
}
