import { LineupScreen } from "@/components/organizer/setup/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { loadLineupRemote } from "@/lib/organizer/setup-save";
import { openSetup } from "@/lib/organizer/setup-page";

export default async function LineupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const loaded = await loadLineupRemote(event.id);
  const row = loaded.row;
  return (
    <LineupScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      organiserName={name}
      viewHref={publicHref}
      artists={row?.artists ?? []}
      age={row?.age ?? ""}
      dress={row?.dress ?? ""}
      doors={row?.doors ?? ""}
      reentry={row?.reentry ?? false}
      parking={row?.parking ?? ""}
      access={row?.access ?? ""}
      notice={noticeText(query.notice)}
      gap={loaded.gap}
    />
  );
}
