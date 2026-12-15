import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MyTicketsScreen } from "@/components/my-tickets/MyTicketsScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { loadTicketList } from "@/lib/tickets/my-tickets-server";

export const metadata: Metadata = { title: "Past tickets", robots: { index: false, follow: false } };

export default async function PastTicketsPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const query = await searchParams;
  const view = await loadTicketList(query.sample, "past");
  if (view === "signin") redirect("/auth/sign-in?returnTo=/tickets/past");
  const screen = view.mode === "empty" ? "es1" : "a7";
  return (
    <TicketsShell screen={screen}>
      <MyTicketsScreen {...view} />
    </TicketsShell>
  );
}
