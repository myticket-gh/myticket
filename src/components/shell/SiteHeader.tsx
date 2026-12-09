"use client";

import Link from "next/link";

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
  return (
    <header className="hm-nav-wrap">
      <div className="hm-nav">
        <Link className="hm-logo" href="/">
          My Ticket
        </Link>
        <nav className="hm-nav-links" aria-label="Primary">
          <span className="hm-plain">Explore</span>
          <Link href="/organizer">For organisers</Link>
          <span className="hm-plain">Help</span>
        </nav>
        <form className="hm-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="hm-sr" htmlFor="hm-search">
            Search events
          </label>
          <SearchIcon />
          <input
            id="hm-search"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            autoComplete="off"
          />
        </form>
        <button type="button" className="hm-icon-btn hm-search-open" aria-label="Search" aria-haspopup="dialog" aria-controls="hm-search-sheet" onClick={onOpenSearch}>
          <SearchIcon />
        </button>
        {signedIn ? <span className="hm-ticket">Your ticket</span> : null}
        <a className="hm-btn hm-nav-sell" href="#sell">
          Sell tickets
        </a>
        {signedIn ? null : (
          <Link className="hm-btn hm-btn-soft hm-nav-signin" href="/auth/sign-in">
            Sign in
          </Link>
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
