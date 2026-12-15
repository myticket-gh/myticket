import { DatesScreen } from "@/components/organizer/setup/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";
import { loadDatesRemote } from "@/lib/organizer/setup-save";

export default async function DatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const loaded = await loadDatesRemote(event.id);
  const row = loaded.row;
  return (
    <DatesScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      organiserName={name}
      viewHref={publicHref}
      span={row?.span ?? "several"}
      days={row?.days ?? []}
      passes={row?.passes ?? []}
      notice={noticeText(query.notice)}
      gap={loaded.gap}
    />
  );
}
