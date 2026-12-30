import { notFound, redirect } from "next/navigation";

import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { CreateEventScreen, type CreateEventDraft } from "@/components/organizer/tools/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { cityCookieName, normaliseCity } from "@/lib/organizer/display-name";


function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

/** Splits a stored timestamp into Ghana (GMT) date and time for the editor inputs. */
function ghanaParts(iso: string): { date: string; time: string } {
  const value = new Date(iso);
  if (!iso || Number.isNaN(value.getTime())) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

async function loadDescription(eventId: string): Promise<string> {
  if (isLocalPreview()) return memoryStore().listMine().find((item) => item.id === eventId)?.description ?? "";
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("events").select("description").eq("id", eventId).maybeSingle();
    return data?.description ?? "";
  } catch {
    return "";
  }
}

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="Edit event" returnTo={`/organizer/events/${id}/edit`} />
      </PageChrome>
    );
  }
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  if (event.status !== "draft") redirect(`/organizer/events/${event.id}`);
  const name = "name" in data && data.name ? data.name : "Organiser";
  const tier = event.tiers[0];
  const start = ghanaParts(event.startsAt);
  const end = ghanaParts(event.endsAt);
  const draft: CreateEventDraft = {
    id: event.id,
    title: event.title,
    venue: event.venue,
    description: await loadDescription(event.id),
    visibility: event.visibility,
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    tierId: tier?.id ?? null,
    tierName: tier?.name ?? "General",
    quantity: tier?.quantity ?? 50,
    priceCedis: tier ? (tier.pricePesewas / 100).toFixed(2) : "0",
    status: event.status,
    posterUrl: event.posterUrl ?? null,
    tiers: event.tiers.map((item, index) => ({
      key: item.id || ("tier-" + index),
      id: item.id,
      name: item.name,
      price: (item.pricePesewas / 100).toFixed(2),
      quantity: String(item.quantity),
    })),
    city: normaliseCity(readCookie((await headers()).get("cookie"), cityCookieName(event.id))) ?? null,
  };
  return (
    <CreateEventScreen
      live
      organiserName={name}
      viewHref={`/organizer/events/${event.id}`}
      notice={noticeText(notice)}
      freeHref={`/organizer/events/${event.id}/tickets`}
      datesHref={`/organizer/events/${event.id}/dates`}
      draft={draft}
    />
  );
}
