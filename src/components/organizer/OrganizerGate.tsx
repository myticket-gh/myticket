import Link from "next/link";

import { FlowBack } from "@/components/organizer/FlowBack";

import { signInHref } from "@/lib/auth/return-to";

export function OrganizerGate({
  title = "Your events",
  returnTo,
}: {
  title?: string;
  returnTo: string;
}) {
  return (
    <main className="hm-gate hm-wrap">
      <p className="hm-gate-back">
        <FlowBack fallback="/events">← Back</FlowBack>
      </p>
      <div className="hm-gate-card">
        <h1>{title}</h1>
        <p>Sign in to create an event and see the tickets you sell.</p>
        <div className="hm-gate-actions">
          <Link className="hm-btn" href={signInHref(returnTo)}>
            Sign in
          </Link>
          <Link className="hm-btn hm-btn-soft" href="/">
            Explore events
          </Link>
        </div>
      </div>
    </main>
  );
}
