import type { Metadata } from "next";

import { TicketPass } from "@/components/ticket/TicketPass";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false, follow: false },
};

export default async function ConfirmationTicketPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <TicketPass reference={reference} heading="h1" />;
}
