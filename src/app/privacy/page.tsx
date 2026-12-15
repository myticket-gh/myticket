import type { Metadata } from "next";

import { PrivacyScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Draft privacy notice for My Ticket, under the Data Protection Act, 2012. Needs legal review.",
};

export default function PrivacyPage() {
  return <PrivacyScreen />;
}
