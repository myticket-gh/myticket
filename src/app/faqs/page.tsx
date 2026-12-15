import type { Metadata } from "next";

import { FaqScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "FAQs",
  description: "Answers for buyers, organisers, and gate staff.",
};

export default function FaqsPage() {
  return <FaqScreen />;
}
