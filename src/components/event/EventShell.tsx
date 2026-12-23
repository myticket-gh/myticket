"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteMenu } from "@/components/shell/SiteMenu";
import { useNavSession } from "@/components/shell/use-nav-session";
import { useTicketHref } from "@/components/shell/use-ticket-href";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget } from "@/lib/nav/public-links";

export function EventShell({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const session = useNavSession();
  const ticket = useTicketHref();
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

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
          signedIn={session.signedIn}
          showTicket={session.signedIn || ticket.cached}
          ticketHref={session.signedIn ? "/tickets" : ticket.href}
          onClose={closeMenu}
        />
      </Sheet>
      <Sheet open={searchOpen} title="Search" from="top" sheetId="hm-search-sheet" onClose={closeSearch}>
        <form className="hm-sheet-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="ev-search">
            Search events
          </label>
          <input
            id="ev-search"
            name="q"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            value={query}
            autoComplete="off"
            data-autofocus=""
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
      </Sheet>
    </div>
  );
}
