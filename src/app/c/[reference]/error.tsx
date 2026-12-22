"use client";

import Link from "next/link";

export default function CheckoutError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error("checkout_route_error", { digest: error.digest, message: error.message });

  return (
    <main className="screen" role="alert">
      <h1>Something went wrong</h1>
      <p>We could not load this checkout. Please try again.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--s3)", marginTop: "var(--s4)" }}>
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn btn-quiet" href="/">
          Go to homepage
        </Link>
      </div>
    </main>
  );
}
