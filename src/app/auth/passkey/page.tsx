import type { Metadata } from "next";

import { PasskeyLive } from "@/components/auth/live";

export const metadata: Metadata = { title: "Add a passkey · My Ticket" };

export default function PasskeyPage() {
  return <PasskeyLive />;
}
