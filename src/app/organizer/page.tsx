import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { OrganizerLanding } from "@/components/organizer/OrganizerLanding";
import { StartScreen } from "@/components/organizer/hub/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser } from "@/lib/organizer/actions";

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
    const name = data.name || "Kwesi";
    const first = name.split(/\s+/)[0] ?? "Kwesi";
    return <StartScreen organiserName={name} firstName={first} initial={first.slice(0, 1).toUpperCase()} />;
  }
  return (
    <PageChrome signedIn accountName={data.name}>
      <OrganizerLanding name={data.name} notice={notice} payoutReady={data.payoutReady} />
    </PageChrome>
  );
}
