"use client";

import { useCallback, useState, type ReactNode } from "react";

import { Sheet } from "@/components/home/Sheet";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteLink } from "@/components/shell/SiteLink";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl, cityLinkTarget, headerHref } from "@/lib/nav/public-links";
import "@/styles/home.css";
import "@/styles/account-security.css";

import { ChevronLeft, HelpIcon } from "./icons";

export function SecurityChrome({
  children,
  signedIn,
}: {
  children: ReactNode;
  signedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const counts = buildHome(new Date()).cityCounts;
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <div className="as-root">
      <div className="as-desk-chrome hm-root">
        <SiteHeader
          signedIn={signedIn}
          query={query}
          menuOpen={menuOpen}
          onQuery={setQuery}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />
      </div>
      {children}
      <div className="as-desk-chrome hm-root">
        <SiteFooter
          counts={counts}
          onCity={(city: CityId) => {
            const known = cityFromUrl(window.location.search, window.location.pathname);
            window.location.assign(cityLinkTarget(city, known));
          }}
        />
      </div>
      <Sheet open={menuOpen} title="Menu" from="top" sheetId="as-menu-sheet" onClose={closeMenu}>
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
      <Sheet open={searchOpen} title="Search" from="top" sheetId="as-search-sheet" onClose={closeSearch}>
        <form className="hm-sheet-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="as-search">
            Search events
          </label>
          <input id="as-search" name="q" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button type="submit">Search</button>
        </form>
      </Sheet>
    </div>
  );
}

export function BackButton({ href }: { href: string }) {
  return (
    <a className="as-back" href={href} aria-label="Back">
      <ChevronLeft />
    </a>
  );
}

export function HelpRow() {
  return (
    <p className="as-help">
      <HelpIcon />
      <span>
        Need help? <a href="/help">Help centre</a>
      </span>
    </p>
  );
}

export function Dock({
  label,
  disabled,
  href,
  danger,
  secondary,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  href?: string;
  danger?: boolean;
  secondary?: { label: string; href: string };
  onClick?: () => void;
}) {
  const className = danger ? "as-btn as-danger" : "as-btn";
  return (
    <div className="as-dock">
      <HelpRow />
      <hr className="as-dock-rule" />
      {href && !disabled ? (
        <a className={className} href={href}>
          {label}
        </a>
      ) : (
        <button type="button" className={className} disabled={disabled} onClick={onClick}>
          {label}
        </button>
      )}
      {secondary ? (
        <a className="as-btn as-soft" href={secondary.href}>
          {secondary.label}
        </a>
      ) : null}
    </div>
  );
}
