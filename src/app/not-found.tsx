import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { MissingQueryLine } from "@/components/status/MissingScreen";
import { StatusScreen } from "@/components/status/StatusScreen";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <StatusScreen
      heading="Page not found"
      line={
        <Suspense fallback="This page is not on My Ticket.">
          <MissingQueryLine />
        </Suspense>
      }
      actions={
        <>
          <Link className="hm-btn" href="/">
            Go to homepage
          </Link>
          <Link className="hm-btn hm-btn-soft" href="/#events">
            Explore events
          </Link>
        </>
      }
    />
  );
}
