import type { Metadata } from "next";

import { TransferScreen } from "@/components/tickets/TransferScreen";
import { TransferShell } from "@/components/tickets/TransferShell";
import { transferTestCodesEnabled } from "@/lib/tickets/transfer-test-codes";
import { loadClaim } from "@/lib/tickets/transfer-load";

export const metadata: Metadata = { title: "Claim ticket", robots: { index: false, follow: false } };

export default async function ClaimCodePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ name?: string; error?: string; code?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const model = await loadClaim(token, "code", query.error);
  const reveal = transferTestCodesEnabled();
  const testCode = reveal ? (query.code ?? "").replace(/\D/g, "").slice(0, 6) : "";
  const testCodeLabel = testCode.length === 6 ? `TEST ONLY · code ${testCode}` : null;
  if (model.frame === "used") {
    return (
      <TransferShell>
        <TransferScreen model={model} />
      </TransferShell>
    );
  }
  return (
    <TransferShell>
      <TransferScreen model={{ ...model, frame: "code", holderName: query.name?.trim() || model.holderName, shownCode: "", testCodeLabel }} />
    </TransferShell>
  );
}
