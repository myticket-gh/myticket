import { WhatsappScreen } from "@/components/organizer/manage/Screens";
import { openManaged } from "@/lib/organizer/manage-data";

export default async function WhatsappSalesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const managed = await openManaged(id);
  const publicHref = managed.event.visibility === "private" && managed.event.privateKey ? `/e/${managed.event.slug}?k=${managed.event.privateKey}` : `/e/${managed.event.slug}`;
  return (
    <WhatsappScreen
      eventId={managed.event.id}
      sales={managed.whatsappSales}
      code={managed.whatsappCode}
      canEdit={managed.role === "owner"}
      slug={managed.event.slug}
      backHref={`/organizer/events/${managed.event.id}`}
      viewHref={publicHref}
      organiserName={managed.organiserName}
    />
  );
}
