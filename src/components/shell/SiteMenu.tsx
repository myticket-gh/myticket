"use client";

import { headerHref } from "@/lib/nav/public-links";
import { createClient } from "@/lib/supabase/client";

import { SiteLink } from "./SiteLink";

export function SiteMenu({
  signedIn,
  showTicket,
  ticketHref,
  onClose,
}: {
  signedIn: boolean;
  showTicket: boolean;
  ticketHref: string;
  onClose: () => void;
}) {
  async function signOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      /* local preview may have no auth client */
    }
    window.location.assign("/");
  }

  return (
    <nav className="hm-sheet-nav hm-menu-nav" aria-label="Menu">
      <SiteLink href={headerHref.explore} onClick={onClose}>
        Explore
      </SiteLink>
      <SiteLink href="/organizer" onClick={onClose}>
        For organisers
      </SiteLink>
      <SiteLink href="/find" onClick={onClose}>
        Find my tickets
      </SiteLink>
      <SiteLink href={headerHref.help} onClick={onClose}>
        Help
      </SiteLink>
      <div className="hm-menu-pills">
        {signedIn ? (
          <>
            <SiteLink className="hm-btn" href="/tickets" onClick={onClose}>
              Your tickets
            </SiteLink>
            <SiteLink className="hm-btn hm-btn-soft" href="/organizer" onClick={onClose}>
              Your events
            </SiteLink>
            <SiteLink className="hm-btn hm-btn-soft" href="/account" onClick={onClose}>
              Account
            </SiteLink>
            <button type="button" className="hm-btn hm-btn-soft" onClick={() => void signOut()}>
              Sign out
            </button>
          </>
        ) : (
          <>
            {showTicket ? (
              <SiteLink className="hm-btn hm-btn-soft" href={ticketHref} onClick={onClose}>
                Your tickets
              </SiteLink>
            ) : (
              <SiteLink className="hm-btn hm-btn-soft" href="/auth/sign-in" onClick={onClose}>
                Sign in
              </SiteLink>
            )}
            <SiteLink className="hm-btn" href="/organizer" onClick={onClose}>
              Sell tickets
            </SiteLink>
          </>
        )}
      </div>
    </nav>
  );
}
