import type { Metadata } from "next";

import { CookiesScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Cookies",
  description: "Draft cookie notice for My Ticket. Needs legal review.",
};

export default function CookiesPage() {
  return <CookiesScreen />;
}
