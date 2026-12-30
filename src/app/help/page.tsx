import "@/styles/gate-wave5d.css";
import type { Metadata } from "next";

import { HelpScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Help",
  description: "Find answers about tickets, payments, selling, and the gate scanner.",
};

export default function HelpPage() {
  return <HelpScreen />;
}
