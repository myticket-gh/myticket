import type { ReactNode } from "react";
import Link from "next/link";
import { FlowBack } from "@/components/organizer/FlowBack";

import { OrganiserShell } from "@/components/organizer/frames/Shell";
import "@/styles/organiser-hub.css";

import { Glyph } from "./Glyphs";

export function HubFrame({
  organiserName,
  viewHref,
  title,
  backHref,
  closeHref,
  more,
  plusHref,
  solo = false,
  hideBar = false,
  phoneAction,
  side,
  overlay,
  children,
}: {
  organiserName: string;
  viewHref: string;
  title: string;
  backHref?: string;
  closeHref?: string;
  more?: ReactNode;
  plusHref?: string;
  solo?: boolean;
  hideBar?: boolean;
  phoneAction?: ReactNode;
  side?: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
      <main className="hb-page">
        <div className={solo || !side ? "hb-layout hb-solo" : "hb-layout"}>
          <div className="hb-copy">
            {hideBar ? null : (
            <div className="hb-bar">
              {closeHref ? (
                <Link className="hb-icon" href={closeHref} aria-label="Close">
                  <Glyph name="close" />
                </Link>
              ) : backHref ? (
                <FlowBack className="hb-icon" fallback={backHref} ariaLabel="Back">
                  <Glyph name="back" />
                </FlowBack>
              ) : (
                <span />
              )}
              <h1>{title}</h1>
              {more ?? (plusHref ? (
                <Link className="hb-more" href={plusHref} aria-label="New event">
                  <Glyph name="plus" />
                </Link>
              ) : (
                <span />
              ))}
            </div>
            )}
            {children}
            {phoneAction ? <div className="hb-action hb-phone">{phoneAction}</div> : null}
          </div>
          {side ? <aside className="hb-side">{side}</aside> : null}
        </div>
        <footer className="hb-foot">
          <span>© 2026 My Ticket</span>
          <nav aria-label="Footer">
            <a href="/help">Help centre</a>
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Contact us</a>
          </nav>
        </footer>
        {overlay}
      </main>
    </OrganiserShell>
  );
}
