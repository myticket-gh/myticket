import { TicketQrScreen } from "@/components/organizer/manage/Screens";
import { openManaged } from "@/lib/organizer/manage-data";

export default async function TicketQrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const managed = await openManaged(id);
  const publicHref = managed.event.visibility === "private" && managed.event.privateKey ? `/e/${managed.event.slug}?k=${managed.event.privateKey}` : `/e/${managed.event.slug}`;
  return (
    <TicketQrScreen
      eventId={managed.event.id}
      title={managed.event.title}
      fixedQr={managed.fixedQr}
      walletBackup={managed.walletBackup}
      locked={managed.ticketsSold > 0}
      backHref={`/organizer/events/${managed.event.id}`}
      viewHref={publicHref}
      organiserName={managed.organiserName}
    />
  );
}
