import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventView } from "@/components/event/EventView";
import { isPublicEventUnavailable, loadPublicEvent } from "@/lib/events/load";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ k?: string }> };

const unavailableMeta: Metadata = {
  title: "Event · My Ticket",
  robots: { index: false, follow: false },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const event = await loadPublicEvent(slug, "");
    if (!event || event.privateLocked) return { title: "Event · My Ticket" };
    return { title: `${event.title} · My Ticket`, description: event.description };
  } catch (error) {
    if (!isPublicEventUnavailable(error)) throw error;
    return unavailableMeta;
  }
}

export default async function EventPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { k } = await searchParams;
  const event = await loadPublicEvent(slug, k ?? "");
  if (!event) notFound();
  return <EventView event={event} />;
}
