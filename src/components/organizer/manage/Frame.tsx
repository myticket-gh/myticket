import type { ReactNode } from "react";

import { BackButton, OrganiserShell } from "@/components/organizer/frames/Shell";
import "@/styles/organiser-manage.css";

export function ManageFrame({
  organiserName,
  viewHref,
  title,
  backHref,
  action,
  pin = false,
  solo = false,
  children,
}: {
  organiserName: string;
  viewHref: string;
  title: string;
  backHref: string;
  action?: ReactNode;
  pin?: boolean;
  solo?: boolean;
  children: ReactNode;
}) {
  return (
    <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
      <div className={pin ? "mp-page mp-pin" : "mp-page"}>
        <div className={solo ? "mp-layout mp-solo" : "mp-layout"}>
          <div className="mp-copy">
            <div className="og-bar">
              <BackButton href={backHref} />
              <h1>{title}</h1>
              <span />
            </div>
            {children}
          </div>
          {action ? <div className="mp-action">{action}</div> : <div />}
        </div>
        <footer className="mp-foot">
          <span>© 2026 My Ticket</span>
          <nav aria-label="Footer">
            <a href="/help">Help centre</a>
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Contact us</a>
          </nav>
        </footer>
      </div>
    </OrganiserShell>
  );
}

export function SaveButton({ cream = false, label = "Save", form }: { cream?: boolean; label?: string; form?: string }) {
  return (
    <button className={cream ? "mp-btn mp-cream-dark" : "mp-btn"} type="submit" form={form}>
      {label}
    </button>
  );
}
