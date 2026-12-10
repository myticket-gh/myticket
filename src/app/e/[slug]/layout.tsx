import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { isPublicEventUnavailable, loadPublicEvent } from "@/lib/events/load";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/** Reject an unknown slug before the page loading boundary, so the response stays a 404. */
export default async function EventLayout({ children, params }: Props) {
  const { slug } = await params;
  try {
    const event = await loadPublicEvent(slug, "");
    if (!event) notFound();
  } catch (error) {
    if (!isPublicEventUnavailable(error)) throw error;
  }
  return children;
}
