import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadTransfer } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Ticket", robots: { index: false, follow: false } };

export default async function TicketReturnedPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const model = await loadTransfer(reference, "returned", undefined);
  if (model === "signin") redirect(`/auth/sign-in?returnTo=/tickets/${encodeURIComponent(reference)}/returned`);
  return (
    <TransferShell>
      <TransferScreen model={model} />
    </TransferShell>
  );
}
