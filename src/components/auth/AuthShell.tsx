import Link from "next/link";
import type { ReactNode } from "react";

import { buildHome } from "@/lib/events/home";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { headerHref } from "@/lib/nav/public-links";
import "@/styles/home.css";
import "@/styles/sign-in.css";

import { BackIcon, ChevronIcon, SearchIcon } from "./icons";

export type ShellNav = "public" | "signed" | "setup";


export function AuthShell({
  preview = false,
  nav,
  layout = "wide",
  phoneTitle,
  step,
  onBack,
  signedName,
  children,
  bar,
}: {
  preview?: boolean;
  nav: ShellNav;
  layout?: "wide" | "narrow";
  phoneTitle?: string;
  step?: string;
  onBack?: () => void;
  signedName?: string;
  children: ReactNode;
  bar?: ReactNode;
}) {
  const back = (
    <button type="button" className="si-iconbtn" aria-label="Back" onClick={onBack}>
      <BackIcon />
    </button>
  );

  return (
    <div className="si-root" data-preview={preview ? "true" : "false"} data-layout={layout}>
      <div className="si-chrome" />
      {nav === "setup" ? (
        <header className="si-deskbar">
          <Link className="si-word" href="/">
            My Ticket
          </Link>
          <span className="si-muted-label">Setting up your account</span>
        </header>
      ) : (
        <header className="si-nav">
          <Link className="si-word" href="/">
            My Ticket
          </Link>
          <Link className="si-on" href={headerHref.explore}>
            Discover
          </Link>
          <Link href={headerHref.ticket}>My tickets</Link>
          <Link href="/?city=Accra">
            Accra <ChevronIcon />
          </Link>
          <span className="si-grow" />
          <Link className="si-nav-search" href="/search">
            <SearchIcon />
            <span>Search events</span>
          </Link>
          <Link className="si-sell" href="/#sell">
            Sell tickets
          </Link>
          {nav === "signed" ? <span className="si-pill">{signedName || "You"}</span> : null}
        </header>
      )}
      <div className="si-phonebar">
        {back}
        {phoneTitle ? <h1>{phoneTitle}</h1> : <span className="si-grow" />}
        <span className="si-step">{step ?? ""}</span>
      </div>
      <main className="si-main">
        <div className="si-column">
          {nav !== "public" ? (
            <div className="si-deskhead">
              {back}
              <h1>{phoneTitle}</h1>
              {step ? <span className="si-step">{step}</span> : null}
            </div>
          ) : null}
          {children}
        </div>
      </main>
      {bar ? <div className="si-bar">{bar}</div> : null}
      <div className="hm-root af-sitefoot">
        <SiteFooter counts={buildHome(new Date()).cityCounts} />
      </div>
    </div>
  );
}
