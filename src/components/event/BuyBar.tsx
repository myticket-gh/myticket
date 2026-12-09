"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import type { PublicEvent } from "@/lib/events/types";

import { readHold } from "./hold";

const CheckoutFlow = dynamic(() => import("./CheckoutFlow").then((mod) => mod.CheckoutFlow), { ssr: false });

export function BuyBar({ event, siteKey }: { event: PublicEvent; siteKey?: string }) {
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  function refreshBanner() {
    const hold = readHold(event.slug);
    setBanner(hold ? `${hold.tierName} is held. Finish checkout before the timer ends.` : null);
  }

  useEffect(() => {
    const hold = readHold(event.slug);
    setBanner(hold ? `${hold.tierName} is held. Finish checkout before the timer ends.` : null);
  }, [event.slug]);

  const ended = event.status === "ended" || event.status === "cancelled";
  const blocked = event.capBlocked || event.privateLocked || ended || event.tiers.every((tier) => tier.remaining === 0);

  return (
    <>
      {banner ? (
        <p className="note note-warn" role="status">
          {banner}
        </p>
      ) : null}
      <div className="thumb-bar">
        <div className="inner">
          <button
            ref={openerRef}
            className="btn btn-primary"
            type="button"
            disabled={blocked}
            onClick={() => {
              refreshBanner();
              setOpen(true);
            }}
          >
            {event.capBlocked ? "Sales paused" : ended ? "Sales ended" : event.tiers.some((tier) => tier.pricePesewas === 0 && tier.remaining > 0) && event.tiers.every((tier) => tier.pricePesewas === 0) ? "Claim a free ticket" : "Get tickets"}
          </button>
        </div>
      </div>
      {open ? (
        <CheckoutFlow
          event={event}
          siteKey={siteKey}
          openerRef={openerRef}
          open={open}
          onClose={() => {
            setOpen(false);
            refreshBanner();
          }}
        />
      ) : null}
    </>
  );
}
