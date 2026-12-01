import type { Metadata } from "next";

import { TicketPass } from "@/components/ticket/TicketPass";

export const metadata: Metadata = {
  title: "Example ticket",
  robots: { index: false, follow: false },
};

export default function ExampleTicketPage() {
  return <TicketPass example heading="h1" />;
}
