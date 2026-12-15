"use client";

import { headerHref } from "@/lib/nav/public-links";

import { SiteLink } from "./SiteLink";
import { useTicketHref } from "./use-ticket-href";

import { MenuIcon, SearchIcon } from "../home/icons";

export function SiteHeader({
  signedIn,
  query,
  menuOpen,
  onQuery,
  onOpenMenu,
  onOpenSearch,
}: {
  signedIn: boolean;
  query: string;
  menuOpen: boolean;
  onQuery: (query: string) => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}) {
  const ticket = useTicketHref();
  return (
    <header className="hm-nav-wrap">
      <div className="hm-nav">
        <SiteLink className="hm-logo" href="/">
          My Ticket
        </SiteLink>
        <nav className="hm-nav-links" aria-label="Primary">
          <SiteLink href={headerHref.explore}>Explore</SiteLink>
          <SiteLink href="/organizer">For organisers</SiteLink>
          <SiteLink href={headerHref.help}>Help</SiteLink>
        </nav>
        <form className="hm-search" role="search" action="/search" method="get">
          <label className="hm-sr" htmlFor="hm-search">
            Search events
          </label>
          <SearchIcon />
          <input
            id="hm-search"
            name="q"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const trimmed = event.currentTarget.value.trim();
              const params = new URLSearchParams();
              if (trimmed) params.set("q", trimmed);
              window.location.assign(trimmed ? `/search?${params.toString()}` : "/search");
            }}
            autoComplete="off"
          />
        </form>
        <button type="button" className="hm-icon-btn hm-search-open" aria-label="Search" aria-haspopup="dialog" aria-controls="hm-search-sheet" onClick={onOpenSearch}>
          <SearchIcon />
        </button>
        {signedIn || ticket.cached ? (
          <SiteLink className="hm-ticket" href={ticket.href}>
            Your ticket
          </SiteLink>
        ) : null}
        <SiteLink className="hm-btn hm-nav-sell" href="/#sell">
          Sell tickets
        </SiteLink>
        {signedIn ? null : (
          <SiteLink className="hm-btn hm-btn-soft hm-nav-signin" href="/auth/sign-in">
            Sign in
          </SiteLink>
        )}
        <button
          type="button"
          className="hm-icon-btn hm-nav-menu"
          aria-label="Menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls="hm-menu-sheet"
          onClick={onOpenMenu}
        >
          <MenuIcon />
        </button>
      </div>
    </header>
  );
}
