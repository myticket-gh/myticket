import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadTransfer } from "@/lib/tickets/transfer-load";
import { friendFirstName } from "@/lib/tickets/transfers";

export const metadata: Metadata = { title: "Transfer ticket", robots: { index: false, follow: false } };

export default async function TransferOfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ confirm?: string; contact?: string; error?: string }>;
}) {
  const { reference } = await params;
  const query = await searchParams;
  const model = await loadTransfer(reference, "offer", query.error);
  if (model === "signin") redirect(`/auth/sign-in?returnTo=/tickets/${encodeURIComponent(reference)}/transfer`);
  const contact = query.contact?.trim() || model.contact;
  return (
    <TransferShell>
      <TransferScreen
        model={{ ...model, contact, friend: contact ? friendFirstName(contact) : model.friend }}
        confirm={query.confirm === "1" && contact.length > 0}
      />
    </TransferShell>
  );
}
