import "@/styles/gate-wave5d.css";
import type { ReactNode } from "react";

import { EventShell } from "@/components/event/EventShell";
import "@/styles/account.css";
import "@/styles/home.css";

export function AccountShell({ children, screen }: { children: ReactNode; screen: string }) {
  return (
    <EventShell>
      <main className="ac-page" data-account-screen={screen}>
        {children}
      </main>
    </EventShell>
  );
}

export function AccountBar({ title, back }: { title: string; back: string }) {
  return (
    <div className="ac-bar">
      <a className="ac-back" href={back} aria-label="Back">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
      <h1>{title}</h1>
    </div>
  );
}
