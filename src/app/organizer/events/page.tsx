import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { MyEventsScreen, type MyEventRow } from "@/components/organizer/hub/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser, loadSales } from "@/lib/organizer/actions";
import { formatCedis } from "@/lib/fees/quote";
import { eventCapacity } from "@/lib/organizer/live-frames";

function thumbOf(title: string): string {
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 6).toUpperCase();
  return `${words[0].slice(0, 3).toUpperCase()}\n${words[1].slice(0, 3).toUpperCase()}`;
}

export default async function EventList() {
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="My events" returnTo="/organizer/events" />
      </PageChrome>
    );
  }
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const rows: MyEventRow[] = [];
  for (const event of data.events) {
    const ended = event.status === "ended" || new Date(event.endsAt).getTime() < Date.now();
    const draft = event.status === "draft";
    let amount: string | undefined;
    let sold: string | undefined;
    try {
      const sales = await loadSales(event.id);
      amount = formatCedis(sales.facePesewas);
      sold = ended ? `${sales.ticketsSold} went` : `${sales.ticketsSold} / ${eventCapacity(event.tiers)}`;
    } catch {
      sold = undefined;
    }
    const when = `${new Date(event.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${event.venue}`;
    rows.push({
      href: draft ? `/organizer/events/${event.id}/edit` : `/organizer/events/${event.id}`,
      title: event.title,
      when: draft ? `${when} · not published` : when,
      amount: draft ? undefined : amount,
      sold: draft ? undefined : sold,
      status: draft ? "draft" : ended ? "ended" : "live",
      thumb: thumbOf(event.title),
      posterUrl: event.posterUrl ?? null,
      editHref: draft ? `/organizer/events/${event.id}/edit` : undefined,
    });
  }
  return <MyEventsScreen organiserName={organiserName} backHref="/organizer" rows={rows} payoutLine="See payouts" />;
}
