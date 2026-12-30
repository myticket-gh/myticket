import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { PageChrome } from "@/components/shell/PageChrome";
import { CreateEventScreen } from "@/components/organizer/tools/Screens";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="Create an event" returnTo="/organizer/events/new" />
      </PageChrome>
    );
  }
  const name = "name" in data && data.name ? data.name : "Organiser";
  return (
    <CreateEventScreen
      live
      organiserName={name}
      viewHref="/organizer"
      notice={noticeText(notice)}
      freeHref="/organizer/events/new/free"
      datesHref="/organizer/events/new/dates"
    />
  );
}
