"use client";

import { useEffect, useState } from "react";

import { headerHref } from "@/lib/nav/public-links";
import { readCachedPassRefs } from "@/lib/tickets/pass-cache";
import { ticketHrefFromEntries } from "@/lib/tickets/pass-ui";

/** /find until this device's cached passes are read. `cached` is true when a real pass is stored. */
export function useTicketHref(): { href: string; cached: boolean } {
  const [state, setState] = useState<{ href: string; cached: boolean }>({ href: headerHref.ticket, cached: false });
  useEffect(() => {
    const entries = readCachedPassRefs();
    const real = entries.filter((entry) => entry.reference !== "example" && entry.tickets > 0);
    setState({ href: ticketHrefFromEntries(entries), cached: real.length > 0 });
  }, []);
  return state;
}
