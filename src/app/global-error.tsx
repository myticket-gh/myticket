"use client";

import Link from "next/link";

import { StatusScreen } from "@/components/status/StatusScreen";
import "./globals.css";
import "@/styles/home.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <StatusScreen
          heading="Something went wrong"
          line="Please try again."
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
      </body>
    </html>
  );
}
