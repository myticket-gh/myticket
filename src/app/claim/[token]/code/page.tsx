import type { Metadata } from "next";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { loadClaim } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Claim ticket", robots: { index: false, follow: false } };

export default async function ClaimCodePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ name?: string; error?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const model = await loadClaim(token, "code", query.error);
  if (model.frame === "used") {
    return (
      <TransferShell>
        <TransferScreen model={model} />
      </TransferShell>
    );
  }
  return (
    <TransferShell>
      <TransferScreen model={{ ...model, frame: "code", holderName: query.name?.trim() || model.holderName, shownCode: "" }} />
    </TransferShell>
  );
}
