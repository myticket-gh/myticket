import type { ReactNode } from "react";
import Link from "next/link";

import { noticeText } from "@/lib/organizer/actions";

export function OrganiserChrome({
  title,
  notice,
  wide = false,
  children,
}: {
  title: string;
  notice?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const text = noticeText(notice);
  const warn = notice === "needs_payout" || notice === "pending" || notice === "poster-stub" || notice === "pack-pending";
  const bad = notice === "needs_fix" || notice === "poster-type" || notice === "poster-store" || notice === "pack-mismatch";
  return (
    <main className={wide ? "screen organiser" : "screen"}>
      <p>
        <Link href="/">Home</Link>
        {" · "}
        <Link href="/organizer">Organiser</Link>
      </p>
      <h1>{title}</h1>
      {text ? (
        <p className={bad ? "note note-danger" : warn ? "note note-warn" : "note note-ok"} role="status">
          {text}
        </p>
      ) : null}
      {children}
    </main>
  );
}
