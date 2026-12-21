import { notFound } from "next/navigation";

import { VisibilityScreen } from "@/components/organizer/hub/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { eventCapacity } from "@/lib/organizer/live-frames";

export default async function VisibilityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  return (
    <VisibilityScreen
      live
      eventId={event.id}
      visibility={event.visibility}
      capacity={eventCapacity(event.tiers)}
      waitlist
      backHref={`/organizer/events/${event.id}`}
      viewHref={publicHref}
      organiserName={organiserName}
    />
  );
}
