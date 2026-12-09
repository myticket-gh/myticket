"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { buildHome, type CityCount } from "@/lib/events/home";
import { headerHref } from "@/lib/nav/public-links";

export function StatusScreen({
  heading,
  line,
  actions,
}: {
  heading: string;
  line: string;
  actions: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts: CityCount[] = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <div className="hm-root">
      <title>{heading}</title>
      <SiteHeader
        signedIn={false}
        query={query}
        menuOpen={menuOpen}
        onQuery={setQuery}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <main className="hm-status">
        <div className="hm-wrap">
          <h1>{heading}</h1>
          <p>{line}</p>
          <div className="hm-status-actions">{actions}</div>
        </div>
      </main>
      <SiteFooter counts={counts} onCity={() => window.location.assign("/")} />
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="hm-menu-sheet" onClose={closeMenu}>
        <nav className="hm-sheet-nav" aria-label="Menu">
          <Link href="/auth/sign-in">Sign in</Link>
          <Link href="/#sell" onClick={closeMenu}>
            Sell tickets
          </Link>
          <Link href="/organizer">For organisers</Link>
          <Link href="/find">Find my tickets</Link>
          <Link href={headerHref.explore}>Explore</Link>
          <Link href={headerHref.help}>Help</Link>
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
