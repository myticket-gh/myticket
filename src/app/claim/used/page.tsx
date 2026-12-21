import type { Metadata } from "next";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { sampleTransfer } from "@/lib/tickets/transfers";

export const metadata: Metadata = { title: "Claim a ticket", robots: { index: false, follow: false } };

export default function ClaimUsedPage() {
  return (
    <TransferShell>
      <TransferScreen model={sampleTransfer("used", true)} />
    </TransferShell>
  );
}
