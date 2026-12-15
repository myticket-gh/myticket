import { notFound } from "next/navigation";

import { TicketsScreen } from "@/components/organizer/frames/TicketsScreen";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { loadTierViews } from "@/lib/organizer/live-frames";

export default async function TicketsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; edit?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const loaded = await loadTierViews(id);
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  const name = "name" in data && data.name ? data.name : "Organiser";
  return (
    <TicketsScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      doneHref={`/organizer/events/${event.id}`}
      publicHref={publicHref}
      organiserName={name}
      tiers={loaded.tiers}
      startEditing={query.edit ?? null}
      periodsStored={loaded.periodsStored}
      notice={noticeText(query.notice)}
      nowIso={new Date().toISOString()}
    />
  );
}
