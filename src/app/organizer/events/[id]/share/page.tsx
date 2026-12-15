import { ShareScreen } from "@/components/organizer/manage/Screens";
import { ensureShareCode, openManaged } from "@/lib/organizer/manage-data";

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const managed = await openManaged(id);
  const code = await ensureShareCode(managed.event.id, managed.shareCode);
  const when = new Date(managed.event.startsAt).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Accra",
  });
  const publicHref = managed.event.visibility === "private" && managed.event.privateKey ? `/e/${managed.event.slug}?k=${managed.event.privateKey}` : `/e/${managed.event.slug}`;
  return (
    <ShareScreen
      eventId={managed.event.id}
      title={managed.event.title}
      whenLine={`${when}${managed.venue ? ` · ${managed.venue}` : ""}`}
      code={code}
      posterTitle={managed.event.title.toUpperCase()}
      backHref={`/organizer/events/${managed.event.id}`}
      viewHref={publicHref}
      organiserName={managed.organiserName}
      pdfHref={`/organizer/events/${managed.event.id}/share/poster`}
      pngHref={`/organizer/events/${managed.event.id}/share/qr`}
    />
  );
}
