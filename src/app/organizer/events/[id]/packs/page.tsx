import { PacksScreen } from "@/components/organizer/tools/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { loadFreeUsage } from "@/lib/organizer/manage-data";
import { openSetup } from "@/lib/organizer/setup-page";

export default async function PacksPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const usage = await loadFreeUsage(event.id);
  return (
    <PacksScreen
      live
      eventId={event.id}
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${event.id}`}
      title={event.title}
      used={usage?.used ?? 0}
      allowance={usage?.allowance ?? 100}
      notice={noticeText(query.notice)}
    />
  );
}
