import type { Viewport } from "next";
import Link from "next/link";

import { RouteBehavior } from "@/components/account/RouteBehavior";

import "@/styles/gate-wave5d.css";

export const viewport: Viewport = {
  themeColor: "#151515",
};

export default function GateLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gate-shell">
      <RouteBehavior fallback="/gate-scanner" />
      <nav className="gate-exits" aria-label="Leave the scanner">
        <button type="button" className="gate-exit gate-exit-back" data-step-back="" aria-label="Back">
          <span aria-hidden="true">←</span> Back
        </button>
        <Link className="gate-exit" href="/">
          Home
        </Link>
        <Link className="gate-exit" href="/organizer">
          Organizer
        </Link>
      </nav>
      {children}
    </div>
  );
}
