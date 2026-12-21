import { PreviewScreen } from "@/components/featured/FeaturedScreens";
import { asPlacement, loadFeaturedEvent } from "@/lib/featured/page";

export default async function FeaturedPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ placement?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, view } = await loadFeaturedEvent(id);
  const placement = asPlacement(query.placement);
  return (
    <PreviewScreen
      event={view}
      placement={placement}
      changeHref={`/organizer/events/${event.id}/featured?placement=${placement}`}
      datesHref={`/organizer/events/${event.id}/featured/dates?placement=${placement}`}
      backHref={`/organizer/events/${event.id}/featured?placement=${placement}`}
    />
  );
}
