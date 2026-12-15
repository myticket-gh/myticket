import type { Metadata } from "next";

import { WhatsAppSignInLive } from "@/components/auth/live";

export const metadata: Metadata = { title: "Check WhatsApp · My Ticket" };

export default function WhatsAppSignInPage() {
  return <WhatsAppSignInLive />;
}
