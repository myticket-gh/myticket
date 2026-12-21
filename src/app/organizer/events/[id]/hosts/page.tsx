import { HostsScreen } from "@/components/organizer/setup/Screens";
import { HostsListScreen } from "@/components/organizer/tools/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";
import { loadHostsRemote } from "@/lib/organizer/setup-save";
import type { HostRole } from "@/lib/organizer/setup-model";
import type { TeamPerson } from "@/lib/organizer/tools-model";

export default async function HostsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; add?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref, role } = await openSetup(id);
  const loaded = role === "owner" ? await loadHostsRemote(event.id) : { rows: [], gap: "Only the event owner can add a host." };
  const people: TeamPerson[] = [
    role === "owner"
      ? { name: `${name} (you)`, meta: "Owner · gets payouts", badge: "Owner", tone: "owner", initial: name.slice(0, 1).toUpperCase() }
      : { name: `${name} (you)`, meta: "Co-host", badge: "Co-host", tone: "cohost", initial: name.slice(0, 1).toUpperCase() },
    ...loaded.rows.map((row) => ({
      name: row.contact,
      meta: `${row.role === "gate" ? "Gate scanner" : "Co-host"} · recorded`,
      badge: row.role === "gate" ? "Gate scanner" : "Co-host",
      tone: row.role === "gate" ? ("gate" as const) : ("cohost" as const),
      initial: row.contact.slice(0, 1).toUpperCase(),
    })),
  ];
  if (query.add === "1") {
    const sheetPeople = people.map((person) => ({
      name: person.name,
      meta: person.meta,
      badge: person.badge,
      tone: person.tone === "owner" || person.tone === "cohost" || person.tone === "gate" ? person.tone : "cohost",
    }));
    return (
      <HostsScreen
        live
        eventId={event.id}
        backHref={`/organizer/events/${event.id}`}
        rolesHref={`/organizer/events/${event.id}/gate/roles`}
        organiserName={name}
        viewHref={publicHref}
        people={sheetPeople}
        sheet={{ channel: "phone" as const, contact: "", role: "gate" as HostRole }}
        closeHref={`/organizer/events/${event.id}/hosts`}
        notice={noticeText(query.notice)}
        gap={loaded.gap}
      />
    );
  }
  return (
    <HostsListScreen
      live
      eventId={event.id}
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${event.id}`}
      doneHref={`/organizer/events/${event.id}`}
      addHref={`/organizer/events/${event.id}/hosts?add=1`}
      rolesHref={`/organizer/events/${event.id}/gate/roles`}
      people={people}
      notice={noticeText(query.notice)}
      gap={loaded.gap}
    />
  );
}
