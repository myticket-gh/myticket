"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { missingQueryLine } from "@/lib/nav/public-links";

import { StatusScreen } from "./StatusScreen";

export function MissingScreen() {
  const params = useSearchParams();
  return (
    <StatusScreen
      heading="Page not found"
      line={missingQueryLine(params.get("q"))}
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
