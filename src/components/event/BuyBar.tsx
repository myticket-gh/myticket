"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { HoldTimer } from "@/components/ui/HoldTimer";
import { MoneyText } from "@/components/ui/MoneyText";
import { checkoutMessage, REFUND_RULE } from "@/lib/checkout/copy";
import type { EventPreview } from "@/lib/events/preview";
import { tierBuyerPesewas } from "@/lib/events/price";
import { blockReason, buyEnabled, buyLabel, type BlockReason } from "@/lib/events/page-state";
import type { PublicEvent } from "@/lib/events/types";

import { readHold, writeHold, type StoredHold } from "./hold";

const CheckoutFlow = dynamic(() => import("./CheckoutFlow").then((mod) => mod.CheckoutFlow), { ssr: false });

function noteFor(reason: BlockReason): string | null {
  switch (reason) {
    case "sales_ended":
      return "Sales have ended for this event.";
    case "paused":
      return "Sales are paused for now. This organiser has reached their sales limit, so we can't take this order. You haven't been charged.";
    case "sales_held":
      return checkoutMessage("sales_held");
    case "sold_out":
    case "waitlist_offer":
      return "Sold out.";
    case "waitlist_joined":
      return "You're on the waitlist.";
    case "display_only":
      return "Tickets for this event aren't on sale yet.";
    case "open":
    case "ended":
    case "cancelled":
    case "private":
      return null;
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}

export function BuyBar({
  event,
  siteKey,
  preview,
}: {
  event: PublicEvent;
  siteKey?: string;
  preview?: EventPreview;
}) {
  const [open, setOpen] = useState(Boolean(preview?.startCheckout));
  const [mountedFlow, setMountedFlow] = useState(Boolean(preview?.startCheckout));
  const [joined, setJoined] = useState(preview?.waitlist === "joined");
  const [hold, setHold] = useState<StoredHold | null>(null);
  const [left, setLeft] = useState(0);
  const openerRef = useRef<HTMLButtonElement>(null);

  const reason = blockReason(event, {
    waitlist: joined ? "joined" : preview?.waitlist,
    salesHeld: preview?.salesHeld,
    salesEnded: preview?.salesEnded,
  });
  const enabled = buyEnabled(reason);
  const label = buyLabel(reason, event);
  const note = noteFor(reason);

  useLayoutEffect(() => {
    if (preview?.hold) writeHold(event.slug, preview.hold);
    setHold(readHold(event.slug));
  }, [event.slug, preview?.hold]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => setLeft(Math.max(0, new Date(hold.expiresAt).getTime() - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [hold]);

  function refreshHold() {
    setHold(readHold(event.slug));
  }

  function openCheckout() {
    if (!enabled) return;
    if (reason === "waitlist_offer") {
      setJoined(true);
      return;
    }
    refreshHold();
    setMountedFlow(true);
    setOpen(true);
  }

  return (
    <aside className="ev-card sc-summary" aria-label="Registration">
      <h2 className="ev-label">Registration</h2>
      {hold ? (
        <div className="ev-hold">
          <Banner kind="warning">{`${hold.tierName} is held. Finish checkout before the timer ends.`}</Banner>
          <HoldTimer remainingMs={left} />
          <Button
            variant="secondary"
            onClick={() => {
              setMountedFlow(true);
              setOpen(true);
            }}
          >
            Continue
          </Button>
        </div>
      ) : null}
      {event.tiers.length > 0 ? (
        <ul className="ev-tier-list">
          {event.tiers.map((tier) => (
            <li className="ev-tier-line" key={tier.id}>
              <span>
                <span className="ev-fact-main">{tier.name}</span>
                {tier.admitsCount > 1 ? <span className="ev-muted">Admits {tier.admitsCount}</span> : null}
                {tier.remaining === 0 ? (
                  <span className="sc-badge" data-tone="paused">
                    Sold out
                  </span>
                ) : null}
              </span>
              <MoneyText pesewas={tierBuyerPesewas(tier)} />
            </li>
          ))}
        </ul>
      ) : null}
      {event.displayOnly && typeof event.listPricePesewas === "number" ? (
        <p className="ev-tier-line">
          <span className="ev-fact-main">Price</span>
          <MoneyText pesewas={event.listPricePesewas} from={Boolean(event.listFrom)} />
        </p>
      ) : null}
      {event.tiers.length > 0 || typeof event.listPricePesewas === "number" ? (
        <>
          <p className="ev-muted">Prices include all fees</p>
          <p className="ev-copy">{REFUND_RULE}</p>
        </>
      ) : null}
      {note ? (
        <p className="ev-copy" role="status">
          {note}
        </p>
      ) : null}
      <div className="ev-card-action">
        <Button ref={openerRef} disabled={!enabled} onClick={openCheckout}>
          {label}
        </Button>
      </div>
      {mountedFlow ? (
        <CheckoutFlow
          event={event}
          siteKey={siteKey}
          openerRef={openerRef}
          open={open}
          tierWindows={preview?.tierWindows}
          previewId={preview?.checkout}
          onClose={() => {
            setOpen(false);
            refreshHold();
          }}
        />
      ) : null}
    </aside>
  );
}
