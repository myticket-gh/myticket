"use client";

import { useEffect } from "react";
import Link from "next/link";

import { StatusScreen } from "@/components/status/StatusScreen";
import "@/styles/home.css";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    void import("@sentry/nextjs")
      .then((Sentry) => {
        if (Sentry.getClient()) Sentry.captureException(error);
      })
      .catch(() => undefined);
  }, [error]);

  return (
    <StatusScreen
      heading="Something went wrong"
      line="We hit a temporary snag loading this page. Please try again."
      actions={
        <>
          <button type="button" className="hm-btn" onClick={() => reset()}>
            Try again
          </button>
          <Link className="hm-btn hm-btn-soft" href="/">
            Go to homepage
          </Link>
        </>
      }
    />
  );
}
