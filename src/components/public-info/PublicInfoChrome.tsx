"use client";

import { useCallback, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteMenu } from "@/components/shell/SiteMenu";
import { useNavSession } from "@/components/shell/use-nav-session";
import { useTicketHref } from "@/components/shell/use-ticket-href";
import { buildHome, type CityCount, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget } from "@/lib/nav/public-links";
import "@/styles/home.css";
import "@/styles/public-info.css";

export function PublicInfoChrome({
  children,
  back = false,
  barTitle,
  className,
}: {
  children: ReactNode;
  back?: boolean;
  barTitle?: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts: CityCount[] = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const session = useNavSession();
  const ticket = useTicketHref();

  return (
    <div className="hm-root">
      <SiteHeader
        signedIn={session.signedIn}
        accountName={session.name}
        query={query}
        menuOpen={menuOpen}
        onQuery={setQuery}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <main className={className ? `pi-page ${className}` : "pi-page"}>
        {back ? <InfoBack title={barTitle} heading={className?.includes("pi-help")} /> : null}
        {children}
      </main>
      <SiteFooter
        counts={counts}
        onCity={(city: CityId) => {
          const known = cityFromUrl(window.location.search, window.location.pathname);
          window.location.assign(cityLinkTarget(city, known));
        }}
      />
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="pi-menu-sheet" variant="menu" onClose={closeMenu}>
        <SiteMenu
          signedIn={session.signedIn}
          showTicket={session.signedIn || ticket.cached}
          ticketHref={session.signedIn ? "/tickets" : ticket.href}
          onClose={closeMenu}
        />
      </Sheet>
      <Sheet open={searchOpen} title="Search" from="top" sheetId="pi-search-sheet" onClose={closeSearch}>
        <form className="hm-sheet-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="pi-search">
            Search events
          </label>
          <input id="pi-search" name="q" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button type="submit">Search</button>
        </form>
      </Sheet>
    </div>
  );
}

export function InfoBack({ title, heading = false }: { title?: string; heading?: boolean }) {
  return (
    <div className="pi-backrow">
      <button
        type="button"
        className="pi-back"
        aria-label="Back"
        onClick={() => {
          const referrer = document.referrer;
          if (referrer.startsWith(window.location.origin)) {
            window.history.back();
            return;
          }
          window.location.assign("/");
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {title ? heading ? <h1 className="pi-backtitle">{title}</h1> : <span className="pi-backtitle">{title}</span> : null}
      <span className="pi-backgap" />
    </div>
  );
}
