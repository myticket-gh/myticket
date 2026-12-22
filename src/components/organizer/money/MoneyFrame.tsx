import type { ReactNode } from "react";

import { BackButton, OrganiserShell } from "@/components/organizer/frames/Shell";
import "@/styles/organiser-manage.css";
import "@/styles/organiser-money.css";

export function MoneyFrame({
  organiserName,
  viewHref,
  backHref,
  barTitle,
  barMuted = false,
  barCenter,
  barRight,
  pageTitle,
  titleAddon,
  lead,
  action,
  pin = false,
  wide = false,
  center = false,
  inlineTitle = false,
  children,
}: {
  organiserName: string;
  viewHref: string;
  backHref: string;
  barTitle?: string;
  barMuted?: boolean;
  barCenter?: ReactNode;
  barRight?: ReactNode;
  pageTitle?: string;
  titleAddon?: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
  pin?: boolean;
  wide?: boolean;
  center?: boolean;
  inlineTitle?: boolean;
  children: ReactNode;
}) {
  const headingInBar = Boolean(barTitle) && !pageTitle && !barMuted;
  return (
    <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
      <main className={pin ? "mp-page om-page mp-pin" : "mp-page om-page"}>
        <div className={wide ? "mp-layout om-wide" : action ? "mp-layout" : "mp-layout mp-solo"}>
          <div className="mp-copy">
            <div className={inlineTitle ? "og-bar om-bar om-inline" : barCenter ? "og-bar om-bar om-dash-bar" : "og-bar om-bar"}>
              <BackButton href={backHref} />
              {headingInBar ? (
                <h1>{barTitle}</h1>
              ) : barTitle ? (
                <p className={barMuted ? "om-step" : "om-bar-title"}>{barTitle}</p>
              ) : barCenter ? (
                <div className="om-bar-center">{barCenter}</div>
              ) : (
                <span />
              )}
              {barRight ?? <span />}
            </div>
            {pageTitle ? (
              <div className="om-hero">
                <h1>{pageTitle}</h1>
                {titleAddon}
              </div>
            ) : null}
            {lead ? <div className="om-lead">{lead}</div> : null}
            <div className={center ? "om-center" : undefined}>{children}</div>
          </div>
          {action ? <div className="mp-action">{action}</div> : wide ? null : <div />}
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
      </main>
    </OrganiserShell>
  );
}

export function MoneyGlyph({
  name,
  size = 18,
}: {
  name:
    | "alert"
    | "calendar"
    | "check"
    | "clock"
    | "down"
    | "help"
    | "image"
    | "pause"
    | "scan"
    | "share"
    | "shield"
    | "ticket"
    | "trend"
    | "users";
  size?: number;
}) {
  const paths: Record<typeof name, string> = {
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3M12 9v4M12 17h.01"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>',
    pause: '<circle cx="12" cy="12" r="10"/><path d="M10 9v6M14 9v6"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2"/>',
    trend: '<path d="M3 17 9 11l4 4 8-8"/><path d="M14 7h7v7"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: paths[name] }}
    />
  );
}
