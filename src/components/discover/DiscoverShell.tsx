"use client";

import { useCallback, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteMenu } from "@/components/shell/SiteMenu";
import { useNavSession } from "@/components/shell/use-nav-session";
import { useTicketHref } from "@/components/shell/use-ticket-href";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget } from "@/lib/nav/public-links";

export function DiscoverShell({
  children,
  query = "",
  preview = false,
  signedIn = false,
  accountName = "",
}: {
  children: ReactNode;
  query?: string;
  preview?: boolean;
  signedIn?: boolean;
  accountName?: string;
}) {
  const [text, setText] = useState(query);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const session = useNavSession(signedIn, accountName);
  const ticket = useTicketHref();
  const signedInNow = signedIn || session.signedIn;

  return (
    <div className="hm-root" data-preview={preview ? "true" : undefined}>
      <SiteHeader
        signedIn={signedInNow}
        accountName={session.name || accountName}
        query={text}
        menuOpen={menuOpen}
        onQuery={setText}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />
      {children}
      <SiteFooter
        counts={counts}
        onCity={(city: CityId) => {
          const known = cityFromUrl(window.location.search, window.location.pathname);
          window.location.assign(cityLinkTarget(city, known));
        }}
      />
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="hm-menu-sheet" variant="menu" onClose={closeMenu}>
        <SiteMenu
          signedIn={signedInNow}
          showTicket={signedInNow || ticket.cached}
          ticketHref={signedInNow ? "/tickets" : ticket.href}
          onClose={closeMenu}
        />
      </Sheet>
      <Sheet open={searchOpen} title="Search" from="top" sheetId="hm-search-sheet" onClose={closeSearch}>
        <form className="hm-sheet-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="ds-sheet-search">
            Search events
          </label>
          <input
            id="ds-sheet-search"
            name="q"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            value={text}
            autoComplete="off"
            data-autofocus=""
            onChange={(event) => setText(event.target.value)}
          />
        </form>
      </Sheet>
    </div>
  );
}
