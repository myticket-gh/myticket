import { notFound } from "next/navigation";

import { GuestsScreen } from "@/components/organizer/frames/GuestsScreen";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { loadGuestBoard } from "@/lib/organizer/live-frames";

export default async function GuestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; q?: string; guest?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const board = await loadGuestBoard(id, query.q ?? "");
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  const name = "name" in data && data.name ? data.name : "Organiser";
  const start = query.guest ? "detail" : "list";
  return (
    <GuestsScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      publicHref={publicHref}
      organiserName={name}
      guests={board.guests}
      initialQuery={query.q ?? ""}
      start={start}
      frameList={false}
      countOverride={null}
      csvHref={`/organizer/events/${event.id}/guests/csv`}
      notice={noticeText(query.notice)}
      gap={board.gap}
    />
  );
}
