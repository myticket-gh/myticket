import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { PageChrome } from "@/components/shell/PageChrome";

import { DatesScreen } from "@/components/organizer/setup/Screens";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { isLocalPreview } from "@/lib/checkout/memory";
import { loadDates } from "@/lib/organizer/setup-save";

export default async function NewDatesPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const query = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="Create an event" returnTo="/organizer/events/new/dates" />
      </PageChrome>
    );
  }
  const name = "name" in data && data.name ? data.name : "Organiser";
  const draft = isLocalPreview() ? loadDates("draft") : null;
  return (
    <DatesScreen
      live
      eventId=""
      backHref="/organizer/events/new"
      organiserName={name}
      viewHref="/organizer"
      span={draft?.span ?? "several"}
      days={draft?.days ?? []}
      passes={draft?.passes ?? []}
      notice={noticeText(query.notice)}
      gap={isLocalPreview() ? null : "Save the event first. Days and passes are stored on the event after that."}
    />
  );
}
