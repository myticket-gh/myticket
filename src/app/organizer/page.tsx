import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { OrganizerLanding } from "@/components/organizer/OrganizerLanding";
import { StartScreen } from "@/components/organizer/hub/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { greetingFirstName } from "@/lib/organizer/display-name";

export default async function OrganiserHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate returnTo="/organizer" />
      </PageChrome>
    );
  }
  if (data.events.length === 0) {
    const name = (data.name || "").trim();
    const first = greetingFirstName(name);
    return (
      <StartScreen
        organiserName={name || "Organiser"}
        firstName={first}
        initial={(first || "W").slice(0, 1).toUpperCase()}
        logoUrl={"logoUrl" in data ? data.logoUrl : null}
        notice={noticeText(notice)}
      />
    );
  }
  const drafts = data.events
    .filter((event) => event.status === "draft")
    .map((event) => ({ id: event.id, title: event.title, editHref: "/organizer/events/" + event.id + "/edit" }));
  return (
    <PageChrome signedIn accountName={data.name}>
      <OrganizerLanding name={data.name} notice={noticeText(notice) ?? undefined} payoutReady={data.payoutReady} drafts={drafts} logoUrl={"logoUrl" in data ? data.logoUrl : null} />
    </PageChrome>
  );
}
