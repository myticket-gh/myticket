import type { Metadata } from "next";

import { PricingScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Organisers keep their full ticket price. Buyers pay the booking fee and the payment fee.",
};

export default function PricingPage() {
  return <PricingScreen />;
}
