import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadTransfer } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Transfer cancelled", robots: { index: false, follow: false } };

export default async function TransferCancelledPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const model = await loadTransfer(reference, "cancelled", undefined);
  if (model === "signin") redirect(`/auth/sign-in?returnTo=/tickets/${encodeURIComponent(reference)}/transfer/cancelled`);
  return (
    <TransferShell>
      <TransferScreen model={model} />
    </TransferShell>
  );
}
