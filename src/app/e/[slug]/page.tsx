import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventView } from "@/components/event/EventView";
import { loadPublicEvent } from "@/lib/events/load";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ k?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await loadPublicEvent(slug, "");
  if (!event || event.privateLocked) return { title: "Event · My Ticket" };
  return { title: `${event.title} · My Ticket`, description: event.description };
}

export default async function EventPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { k } = await searchParams;
  const event = await loadPublicEvent(slug, k ?? "");
  if (!event) notFound();
  return <EventView event={event} />;
}
