"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { nameInitial } from "@/lib/account/model";
import { headerHref } from "@/lib/nav/public-links";
import { createClient } from "@/lib/supabase/client";

import { SiteLink } from "./SiteLink";
import { useTicketHref } from "./use-ticket-href";

import { MenuIcon, SearchIcon, TicketIcon } from "../home/icons";

export function SiteHeader({
  signedIn,
  accountName = "",
  query,
  menuOpen,
  pathname,
  onQuery,
  onOpenMenu,
  onOpenSearch,
}: {
  signedIn: boolean;
  accountName?: string;
  query: string;
  menuOpen: boolean;
  pathname?: string;
  onQuery: (query: string) => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}) {
  const ticket = useTicketHref();
  const livePath = usePathname() ?? "/";
  const path = pathname ?? livePath;
  const onSignIn = path === "/auth/sign-in" || path.startsWith("/auth/sign-in/");
  const showTicket = signedIn || ticket.cached;
  const ticketHref = signedIn ? "/tickets" : ticket.href;
  const [accountOpen, setAccountOpen] = useState(false);
  const accountId = useId();
  const accountRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const syncedQuery = useRef(query);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Organisers can upload a profile photo (organizers.logo_url). Show it in the
  // header avatar circle; fall back to the initial when missing or broken.
  useEffect(() => {
    if (!signedIn) {
      setAvatarUrl(null);
      return;
    }
    let cancelled = false;
    try {
      const supabase = createClient();
      void supabase
        .from("organizers")
        .select("logo_url")
        .limit(1)
        .then(
          ({ data }) => {
            if (cancelled) return;
            const url = (data?.[0] as { logo_url?: string | null } | undefined)?.logo_url ?? null;
            setAvatarFailed(false);
            setAvatarUrl(typeof url === "string" && url.trim() ? url : null);
          },
          () => {
            if (!cancelled) setAvatarUrl(null);
          },
        );
    } catch {
      setAvatarUrl(null);
    }
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  // The header search is uncontrolled so text typed before hydration is not
  // wiped when React attaches. Later parent changes (clear filter, suggestion)
  // still write through when the query prop itself changes.
  useLayoutEffect(() => {
    const input = searchRef.current;
    if (!input) return;
    if (query !== syncedQuery.current) {
      input.value = query;
      syncedQuery.current = query;
      return;
    }
    if (input.value !== query) onQuery(input.value);
  }, [query, onQuery]);

  useEffect(() => {
    if (!accountOpen) return;
    function onPointer(event: MouseEvent) {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setAccountOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  async function signOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      /* local preview may have no auth client */
    }
    window.location.assign("/");
  }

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
            ref={searchRef}
            id="hm-search"
            name="q"
            type="search"
            enterKeyHint="search"
            placeholder="Search events"
            defaultValue={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const trimmed = (searchRef.current?.value ?? event.currentTarget.value).trim();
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
        {showTicket ? (
          <SiteLink className="hm-icon-btn hm-ticket" href={ticketHref} aria-label="Your tickets" title="Your tickets">
            <TicketIcon />
          </SiteLink>
        ) : null}
        <SiteLink className="hm-btn hm-nav-sell" href="/organizer">
          Sell tickets
        </SiteLink>
        {signedIn ? (
          <div className="hm-account" ref={accountRef}>
            <button
              type="button"
              className="hm-icon-btn hm-account-btn"
              aria-label="Account"
              title="Account"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              aria-controls={accountId}
              onClick={() => setAccountOpen((open) => !open)}
            >
              {avatarUrl && !avatarFailed ? (
                <img
                  className="hm-account-avatar"
                  src={avatarUrl}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  onError={() => setAvatarFailed(true)}
                  style={{
                    display: "block",
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    borderRadius: "9999px",
                  }}
                />
              ) : (
                <span aria-hidden="true">{nameInitial(accountName || "A")}</span>
              )}
            </button>
            {accountOpen ? (
              <div className="hm-account-menu" id={accountId} role="menu">
                <SiteLink role="menuitem" href="/account">
                  Account
                </SiteLink>
                <SiteLink role="menuitem" href="/account/saved">
                  Saved events
                </SiteLink>
                <SiteLink role="menuitem" href="/organizer">
                  Your events
                </SiteLink>
                <button type="button" role="menuitem" onClick={() => void signOut()}>
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        ) : onSignIn ? null : (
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
