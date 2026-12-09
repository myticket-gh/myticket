import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventSkeleton, EventView } from "@/components/event/EventView";
import { previewView } from "@/lib/events/preview";

type Props = { params: Promise<{ state: string }> };

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function EventPreviewState({ params }: Props) {
  const { state } = await params;
  const view = previewView(state);
  if (!view || view.kind === "missing") notFound();
  if (view.kind === "skeleton") return <EventSkeleton />;
  return <EventView event={view.event} preview={view.preview} />;
}
