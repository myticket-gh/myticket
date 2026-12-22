"use client";

import Link from "next/link";

export default function OrganizerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error("organizer_route_error", { digest: error.digest, message: error.message });

  return (
    <main className="screen organiser" role="alert">
      <h1>Something went wrong</h1>
      <p>We could not load the organiser hub. Please try again.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--s3)", marginTop: "var(--s4)" }}>
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn btn-quiet" href="/organizer">
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
