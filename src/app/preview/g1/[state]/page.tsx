import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventSkeleton, EventView } from "@/components/event/EventView";
import { isOrganiserFrame, OrganiserPreview } from "@/components/organizer/frames/OrganiserPreview";
import { BuyerPreview } from "@/components/preview/BuyerPreview";
import { previewView } from "@/lib/events/preview";
import { buyerPreviewId } from "@/lib/tickets/buyer-preview";
import "@/styles/home.css";

type Props = { params: Promise<{ state: string }>; searchParams: Promise<{ count?: string }> };

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function EventPreviewState({ params, searchParams }: Props) {
  const { state } = await params;
  const query = await searchParams;
  if (isOrganiserFrame(state)) return <OrganiserPreview id={state} />;
  const buyer = buyerPreviewId(state);
  if (buyer) {
    const count = Number(query.count);
    return <BuyerPreview id={buyer} ticketCount={Number.isFinite(count) && count > 0 ? count : undefined} />;
  }
  const view = previewView(state);
  if (!view || view.kind === "missing") notFound();
  if (view.kind === "skeleton") return <EventSkeleton />;
  return <EventView event={view.event} preview={view.preview} />;
}
