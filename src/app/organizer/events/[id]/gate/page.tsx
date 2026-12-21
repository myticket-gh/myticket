import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { HostsListScreen, UnlockScreen } from "@/components/organizer/tools/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { localGateView } from "@/lib/scanner/gate-server";
import { checkedInCount, staffLinks } from "@/lib/scanner/memory";
import type { TeamPerson } from "@/lib/organizer/tools-model";

const LONG_NAME = "A".repeat(60);

export default async function OrganiserGatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unlock?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  const fromDb = id === "e-highlife" ? null : await localGateView(id).catch(() => null);
  if (!event && !fromDb) notFound();
  const name = "name" in data && data.name ? data.name : "Organiser";
  const publicHref = event
    ? event.visibility === "private" && event.privateKey
      ? `/e/${event.slug}?k=${event.privateKey}`
      : `/e/${event.slug}`
    : "/organizer";
  const jar = await cookies();
  const raw = jar.get("gate_once")?.value;
  let created: { token?: string; code?: string; label?: string } | null = null;
  if (raw) {
    try {
      created = JSON.parse(raw) as { token?: string; code?: string; label?: string };
    } catch {
      created = null;
    }
  }
  const links = id === "e-highlife" ? staffLinks(id) : [];
  const count = id === "e-highlife" ? checkedInCount(id) : (fromDb?.checkedIn ?? 0);
  const locked = links.find((link) => !link.revoked && link.lockedUntil != null && link.lockedUntil > Date.now());
  const people: TeamPerson[] = [
    { name: `${name} (you)`, meta: "Owner", badge: "Owner", tone: "owner", initial: name.slice(0, 1).toUpperCase() },
    ...links.map((link) => ({
      name: link.label,
      meta: link.revoked ? "Revoked" : link.lockedUntil && link.lockedUntil > Date.now() ? "Gate staff · code entry locked" : "Gate staff",
      badge: link.revoked ? "Revoked" : link.lockedUntil && link.lockedUntil > Date.now() ? "Locked" : "Scanning",
      tone: link.lockedUntil && link.lockedUntil > Date.now() ? ("gold" as const) : ("ok" as const),
      initial: link.label.slice(0, 1).toUpperCase(),
    })),
  ];
  const notice = created?.code && created.token
    ? `Give ${created.label} this link and code once. Link /gate/${created.token}. Code ${created.code}.`
    : null;
  const screen = locked && query.unlock !== "0" ? (
    <UnlockScreen
      live
      eventId={id}
      linkId={locked.id}
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${id}/hosts`}
      waitHref={`/organizer/events/${id}/gate?unlock=0`}
      people={people}
    />
  ) : (
    <HostsListScreen
      live
      eventId={id}
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${id}`}
      doneHref={`/organizer/events/${id}`}
      addHref={`/organizer/events/${id}/hosts?add=1`}
      rolesHref={`/organizer/events/${id}/gate/roles`}
      people={people}
      notice={notice}
      gap={null}
      showRoles={false}
    />
  );
  return (
    <main>
      <p>
        Checked in: <strong>{count}</strong>
      </p>
      <p>{LONG_NAME}</p>
      {["Akosua Adwoa Ọkọ", "فاطمة", "王伟"].map((guest) => (
        <p key={guest}>{guest}</p>
      ))}
      {screen}
    </main>
  );
}
