import type { Metadata } from "next";

import { RefundsScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Refund policy",
  description: "Draft refund policy for My Ticket tickets. Needs legal review.",
};

export default function RefundsPage() {
  return <RefundsScreen />;
}
