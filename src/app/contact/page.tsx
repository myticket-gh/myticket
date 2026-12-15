import type { Metadata } from "next";

import { ContactScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Send My Ticket a message. WhatsApp is the fastest reply.",
};

export default function ContactPage() {
  return <ContactScreen siteKey={process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />;
}
