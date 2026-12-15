import type { Metadata } from "next";

import { CancelScreen } from "@/components/my-tickets/CancelScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { TicketPass } from "@/components/ticket/TicketPass";
import { loadCancel } from "@/lib/tickets/my-tickets-server";
import { qrSvg } from "@/lib/tickets/qr";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false, follow: false },
};

export default async function ConfirmationTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ cancel?: string; error?: string }>;
}) {
  const { reference } = await params;
  const query = await searchParams;
  if (query.cancel === "1") {
    const model = await loadCancel(reference, query.error === "1");
    if (model) {
      const svg = model.qrSvg || (await qrSvg(model.shareUrl || reference));
      return (
        <TicketsShell screen="b7" cancel>
          <CancelScreen model={{ ...model, qrSvg: svg }} />
        </TicketsShell>
      );
    }
  }
  return <TicketPass reference={reference} heading="h1" />;
}
