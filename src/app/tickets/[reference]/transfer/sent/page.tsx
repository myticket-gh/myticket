import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadTransfer } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Ticket sent", robots: { index: false, follow: false } };

export default async function TransferSentPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { reference } = await params;
  const query = await searchParams;
  const model = await loadTransfer(reference, "sent", query.error);
  if (model === "signin") redirect(`/auth/sign-in?returnTo=/tickets/${encodeURIComponent(reference)}/transfer/sent`);
  const claimPath = query.token ? `/claim/${query.token}` : null;
  return (
    <TransferShell>
      <TransferScreen model={{ ...model, claimPath }} />
    </TransferShell>
  );
}
