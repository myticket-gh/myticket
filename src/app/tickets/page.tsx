import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MyTicketsScreen } from "@/components/my-tickets/MyTicketsScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { loadTicketList } from "@/lib/tickets/my-tickets-server";

export const metadata: Metadata = { title: "My tickets", robots: { index: false, follow: false } };

export default async function MyTicketsPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const query = await searchParams;
  const view = await loadTicketList(query.sample, "upcoming");
  if (view === "signin") redirect("/auth/sign-in?returnTo=/tickets");
  const screen = view.listOnly ? "t5" : view.mode === "loading" ? "sk3" : view.mode === "empty" ? "es1" : "a6";
  return (
    <TicketsShell screen={screen}>
      <MyTicketsScreen {...view} />
    </TicketsShell>
  );
}
