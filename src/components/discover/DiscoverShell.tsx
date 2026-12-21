"use client";

import { useCallback, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteLink } from "@/components/shell/SiteLink";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget, headerHref } from "@/lib/nav/public-links";

export function DiscoverShell({
  children,
  query = "",
  preview = false,
}: {
  children: ReactNode;
  query?: string;
  preview?: boolean;
}) {
  const [text, setText] = useState(query);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <div className="hm-root" data-preview={preview ? "true" : undefined}>
      <SiteHeader
        signedIn={false}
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
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="hm-menu-sheet" onClose={closeMenu}>
        <nav className="hm-sheet-nav" aria-label="Menu">
          <SiteLink href="/auth/sign-in">Sign in</SiteLink>
          <SiteLink href="/#sell" onClick={closeMenu}>
            Sell tickets
          </SiteLink>
          <SiteLink href="/organizer">For organisers</SiteLink>
          <SiteLink href="/find">Find my tickets</SiteLink>
          <SiteLink href={headerHref.explore}>Explore</SiteLink>
          <SiteLink href={headerHref.help}>Help</SiteLink>
        </nav>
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
