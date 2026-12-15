import { RolesScreen } from "@/components/organizer/setup/Screens";
import { openSetup } from "@/lib/organizer/setup-page";

export default async function RolesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, name, publicHref } = await openSetup(id);
  return (
    <RolesScreen
      backHref={`/organizer/events/${event.id}/hosts`}
      organiserName={name}
      viewHref={publicHref}
    />
  );
}
