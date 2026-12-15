import { HostsScreen } from "@/components/organizer/setup/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";
import { loadHostsRemote } from "@/lib/organizer/setup-save";
import type { HostRole } from "@/lib/organizer/setup-model";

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
  const people = [
    role === "owner"
      ? { name: `${name} (you)`, meta: "Owner · gets payouts", badge: "Owner", tone: "owner" as const }
      : { name: `${name} (you)`, meta: "Co-host", badge: "Co-host", tone: "cohost" as const },
    ...loaded.rows.map((row) => ({
      name: row.contact,
      meta: `${row.role === "gate" ? "Gate scanner" : "Co-host"} · recorded`,
      badge: row.role === "gate" ? "Gate scanner" : "Co-host",
      tone: row.role === "gate" ? "gate" as const : "cohost" as const,
    })),
  ];
  const sheet = query.add === "1"
    ? { channel: "phone" as const, contact: "", role: "gate" as HostRole }
    : null;
  return (
    <HostsScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      rolesHref={`/organizer/events/${event.id}/gate/roles`}
      organiserName={name}
      viewHref={publicHref}
      people={people}
      sheet={sheet}
      closeHref={`/organizer/events/${event.id}/hosts`}
      notice={noticeText(query.notice)}
      gap={loaded.gap}
    />
  );
}
