import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ReceiptScreen } from "@/components/my-tickets/ReceiptScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { loadReceipt } from "@/lib/tickets/my-tickets-server";

export const metadata: Metadata = { title: "Receipt", robots: { index: false, follow: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const view = await loadReceipt(reference);
  if (view === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent(`/tickets/${reference}/receipt`)}`);
  if (!view) notFound();
  return (
    <TicketsShell screen="rc1">
      <ReceiptScreen view={view} />
    </TicketsShell>
  );
}
