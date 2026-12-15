import { GettingInScreen } from "@/components/organizer/manage/Screens";
import { openManaged } from "@/lib/organizer/manage-data";

export default async function GettingInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const managed = await openManaged(id);
  const publicHref = managed.event.visibility === "private" && managed.event.privateKey ? `/e/${managed.event.slug}?k=${managed.event.privateKey}` : `/e/${managed.event.slug}`;
  return (
    <GettingInScreen
      live
      eventId={managed.event.id}
      venue={managed.venue}
      instructions={managed.instructions}
      holdersOnly={managed.holdersOnly}
      backHref={`/organizer/events/${managed.event.id}`}
      viewHref={publicHref}
      organiserName={managed.organiserName}
    />
  );
}
