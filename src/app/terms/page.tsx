import type { Metadata } from "next";

import { TermsScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Terms",
  description: "Draft terms for buying and selling tickets on My Ticket. Needs legal review.",
};

export default function TermsPage() {
  return <TermsScreen />;
}
