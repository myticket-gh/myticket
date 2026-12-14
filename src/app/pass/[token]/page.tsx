import type { Metadata } from "next";

import { TicketPass } from "@/components/ticket/TicketPass";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false, follow: false },
};

export default async function TicketTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TicketPass token={token} heading="h1" />;
}
