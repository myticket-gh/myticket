"use client";

import { useCallback, useState } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteMenu } from "@/components/shell/SiteMenu";
import { useNavSession } from "@/components/shell/use-nav-session";
import { useTicketHref } from "@/components/shell/use-ticket-href";
import "@/styles/home.css";

export function FrontDoorChrome() {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const session = useNavSession();
  const ticket = useTicketHref();

  return (
    <div className="hm-root af-sitehead">
      <SiteHeader
        signedIn={session.signedIn}
        accountName={session.name}
        query={query}
        menuOpen={menuOpen}
        onQuery={setQuery}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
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
          <label className="hm-sr" htmlFor="af-sheet-search">
            Search events
          </label>
          <input
            id="af-sheet-search"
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
