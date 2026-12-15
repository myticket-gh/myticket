import type { Metadata } from "next";

import { VerifyLive } from "@/components/auth/live";
import { firstName } from "@/lib/auth/profile";
import { loadBuyerSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Check your WhatsApp · My Ticket" };

export default async function VerifyProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string; state?: string }>;
}) {
  const query = await searchParams;
  const session = await loadBuyerSession();
  const name = firstName(session.name);
  return (
    <VerifyLive
      phone={query.phone ?? session.phone}
      wrong={query.state === "wrong-code"}
      signedName={name || "You"}
    />
  );
}
