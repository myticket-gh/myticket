import type { Metadata } from "next";

import { ProfileLive } from "@/components/auth/live";
import { loadBuyerSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Create account · My Ticket" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const query = await searchParams;
  const session = await loadBuyerSession();
  const missing = query.state === "missing-phone";
  return (
    <ProfileLive
      initialName={session.name}
      email={session.email}
      provider={session.provider}
      initialPhone={missing ? "" : session.phone}
      forceError={missing}
    />
  );
}
