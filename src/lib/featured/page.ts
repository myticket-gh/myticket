import { notFound } from "next/navigation";

import type { FeaturedEventView } from "@/components/featured/FeaturedScreens";
import { loadOrganiser, type OrganiserEvent } from "@/lib/organizer/actions";

import { featuredDatesLabel, featuredQuote, type FeaturedPlacement, type FeaturedSlotRow } from "./model";

function cityFromVenue(venue: string): string {
  const hit = ["Accra", "Kumasi", "Tema", "Takoradi"].find((city) => venue.toLowerCase().includes(city.toLowerCase()));
  return hit ?? "Accra";
}

function shortWhen(startsAt: string): string {
  return new Date(startsAt).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Accra",
  });
}

function dateLine(startsAt: string): string {
  const day = new Date(startsAt)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Accra" })
    .toUpperCase();
  const time = new Date(startsAt).toLocaleTimeString("en-GB", {
    hour: "numeric",
    hour12: true,
    timeZone: "Africa/Accra",
  });
  return `${day} · ${time.replace(" ", " ").toUpperCase()}`;
}

export function eventView(event: OrganiserEvent, organiser: string): FeaturedEventView {
  const city = cityFromVenue(event.venue);
  return {
    id: event.id,
    title: event.title,
    when: shortWhen(event.startsAt),
    whenLong: `${shortWhen(event.startsAt)} · ${city} · On sale`,
    dateLine: dateLine(event.startsAt),
    venue: event.venue,
    organiser,
    city,
    category: "Music",
    eventDay: event.startsAt.slice(0, 10),
  };
}

export async function loadFeaturedEvent(id: string) {
  const data = await loadOrganiser();
  const organiser = "name" in data && data.name ? data.name : "Organiser";
  const event =
    data.events.find((item) => item.id === id) ?? (id === "demo" ? data.events[0] : undefined);
  if (!event) notFound();
  return { data, event, organiser, view: eventView(event, organiser) };
}

export function asPlacement(value: string | undefined): FeaturedPlacement {
  if (value === "category_top" || value === "all_cities" || value === "accra_homepage") return value;
  return "accra_homepage";
}

export function receiptView(slot: FeaturedSlotRow) {
  return {
    receiptCode: slot.receiptCode,
    placement: slot.placement,
    dates: featuredDatesLabel(slot.startDate, slot.endDate, slot.daysCount),
    paidWith: slot.paymentMethodLabel ?? "MTN MoMo",
    quote: featuredQuote(slot.placement, slot.daysCount),
  };
}
