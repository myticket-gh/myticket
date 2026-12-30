import type { ReactNode } from "react";
import Link from "next/link";

import { FlowBack } from "@/components/organizer/FlowBack";

import "@/styles/organiser-frames.css";

function IconBack() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function BackButton({ href }: { href: string }) {
  return (
    <FlowBack className="og-icon" fallback={href} ariaLabel="Back">
      <IconBack />
    </FlowBack>
  );
}

export function CloseButton({ onClick, label = "Close" }: { onClick: () => void; label?: string }) {
  return (
    <button className="og-icon" type="button" onClick={onClick} aria-label={label}>
      <IconClose />
    </button>
  );
}

export function OrganiserShell({
  organiserName,
  viewHref,
  children,
}: {
  organiserName: string;
  viewHref: string;
  children: ReactNode;
}) {
  return (
    <div className="og-root" data-organiser-frame="">
      <header className="og-top">
        <Link className="og-brand" href="/">
          My Ticket
        </Link>
        <Link className="og-pill" href="/organizer">
          Organiser
        </Link>
        <nav className="og-nav" aria-label="Organiser">
          <Link href="/organizer">Dashboard</Link>
          <Link href="/organizer/events">Events</Link>
          <Link href="/organizer/payouts">Payouts</Link>
          <Link href="/organizer/featured">Featured</Link>
        </nav>
        <Link className="og-view" href={viewHref}>
          View as buyer
        </Link>
        <Link className="og-org" href="/organizer">
          {organiserName}
        </Link>
      </header>
      <div className="og-main">{children}</div>
    </div>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m16 16 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
