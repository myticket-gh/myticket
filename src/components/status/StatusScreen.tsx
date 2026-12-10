"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteLink } from "@/components/shell/SiteLink";
import { buildHome, type CityCount, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget, headerHref } from "@/lib/nav/public-links";

export function StatusScreen({
  heading,
  line,
  actions,
  focusHeading = false,
  loadError = false,
}: {
  heading: string;
  line: ReactNode;
  actions: ReactNode;
  focusHeading?: boolean;
  loadError?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);
  const counts: CityCount[] = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <div className="hm-root">
      <SiteHeader
        signedIn={false}
        query={query}
        menuOpen={menuOpen}
        onQuery={setQuery}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <main className="hm-status" data-event-load-error={loadError ? "true" : undefined}>
        <div className="hm-wrap">
          <h1 ref={headingRef} tabIndex={focusHeading ? -1 : undefined}>
            {heading}
          </h1>
          <p>{line}</p>
          <div className="hm-status-actions">{actions}</div>
        </div>
      </main>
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
          <label className="hm-sr" htmlFor="hm-status-search">
            Search events
          </label>
          <input
            id="hm-status-search"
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
