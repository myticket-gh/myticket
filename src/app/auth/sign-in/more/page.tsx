import type { Metadata } from "next";
import { Suspense } from "react";

import { MoreOptionsLive } from "@/components/auth/front-door/live";

export const metadata: Metadata = { title: "More options · My Ticket" };

export default function MoreSignInOptionsPage() {
  return (
    <Suspense fallback={<main className="af-root">Loading…</main>}>
      <MoreOptionsLive />
    </Suspense>
  );
}
