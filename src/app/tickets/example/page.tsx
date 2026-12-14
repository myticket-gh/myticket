import type { Metadata } from "next";

import { TicketPass } from "@/components/ticket/TicketPass";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Ticket",
  robots: { index: false, follow: false },
};

export default function ExampleTicketPage() {
  return <TicketPass example heading="h1" />;
}
