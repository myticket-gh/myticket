import type { ReactNode } from "react";
import Link from "next/link";

import { NavTracker } from "@/components/organizer/NavTracker";
import { ScrollTop } from "@/components/organizer/ScrollTop";
import "@/styles/organiser-frames.css";

export default function OrganizerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ScrollTop />
      <NavTracker />
      <div className="og-home-bar">
        <Link className="og-home-link" href="/">
          Home
        </Link>
      </div>
      {children}
    </>
  );
}
