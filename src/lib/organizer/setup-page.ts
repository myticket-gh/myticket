import { notFound } from "next/navigation";

import { loadOrganiser } from "@/lib/organizer/actions";
import { loadManaged } from "@/lib/organizer/manage-data";

export async function openSetup(eventId: string) {
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === eventId);
  if (!data.signedIn || !event) notFound();
  const managed = await loadManaged(eventId);
  const name = "name" in data && data.name ? data.name : "Organiser";
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  return {
    event,
    name,
    publicHref,
    role: managed?.role ?? "cohost",
  };
}
