import type { Metadata } from "next";

import { ReportScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Report an event",
  description: "Tell My Ticket about an event that looks fake, unsafe, or against the rules.",
};

export default function ReportPage() {
  return <ReportScreen siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />;
}
