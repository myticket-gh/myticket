import type { Metadata } from "next";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadClaim } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Claim a ticket", robots: { index: false, follow: false } };

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const model = await loadClaim(token, "claim", query.error);
  const frame = model.frame === "used" ? "used" : "claim";
  return (
    <TransferShell>
      <TransferScreen model={{ ...model, frame }} />
    </TransferShell>
  );
}
