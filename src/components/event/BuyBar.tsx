"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import type { EventPreview } from "@/lib/events/preview";
import { tierBuyerPesewas } from "@/lib/events/price";
import { blockReason, buyEnabled, buyLabel, type BlockReason } from "@/lib/events/page-state";
import type { PublicEvent } from "@/lib/events/types";
import { formatCountdown } from "@/lib/ui/countdown";

import { readHold, writeHold, type StoredHold } from "./hold";
import { ClockIcon } from "./icons";

const CheckoutFlow = dynamic(() => import("./CheckoutFlow").then((mod) => mod.CheckoutFlow), { ssr: false });

function askPesewas(event: PublicEvent): number | null {
  const open = event.tiers.filter((tier) => tier.remaining > 0);
  const pool = open.length > 0 ? open : event.tiers;
  if (pool.length > 0) return Math.min(...pool.map((tier) => tierBuyerPesewas(tier)));
  if (typeof event.listPricePesewas === "number") return event.listPricePesewas;
  return null;
}

function salesPaused(reason: BlockReason): boolean {
  switch (reason) {
    case "paused":
    case "sales_held":
      return true;
    case "open":
    case "private":
    case "cancelled":
    case "ended":
    case "sales_ended":
    case "sold_out":
    case "display_only":
    case "waitlist_offer":
    case "waitlist_joined":
      return false;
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
  const paused = salesPaused(reason);
  const price = askPesewas(event);

  useLayoutEffect(() => {
    if (preview?.hold) writeHold(event.slug, preview.hold);
    const next = readHold(event.slug);
    setHold(next);
    if (next) setLeft(Math.max(0, new Date(next.expiresAt).getTime() - Date.now()));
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
    <div className="ev-purchase">
      {hold ? (
        <div className="ev-hold" role="status">
          <ClockIcon />
          <p>
            <strong>{`${hold.tierName} is held for ${formatCountdown(left)}.`}</strong> Finish before the timer ends.
          </p>
          <button
            type="button"
            className="ev-hold-go"
            onClick={() => {
              setMountedFlow(true);
              setOpen(true);
            }}
          >
            Continue
          </button>
        </div>
      ) : null}
      <div className="ev-card">
        <div className="ev-card-body">
          {event.tiers.length > 0 ? <p className="ev-card-kicker">Get tickets</p> : null}
          {event.tiers.length > 0 ? (
            <ul className="ev-desk-tiers">
              {event.tiers.map((tier) => (
                <li className={tier.remaining === 0 ? "ev-desk-tier is-out" : "ev-desk-tier"} key={tier.id}>
                  <span className="ev-desk-tier-copy">
                    <span className="ev-desk-tier-name">{tier.name}</span>
                    {tier.admitsCount > 1 ? <span className="ev-muted">Admits {tier.admitsCount}</span> : null}
                  </span>
                  <MoneyText pesewas={tierBuyerPesewas(tier)} />
                  {tier.remaining === 0 ? <span className="ev-badge">Sold out</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {event.displayOnly && typeof event.listPricePesewas === "number" && event.tiers.length === 0 ? (
            <p className="ev-desk-tier">
              <span className="ev-desk-tier-name">Price</span>
              <MoneyText pesewas={event.listPricePesewas} from={Boolean(event.listFrom)} />
            </p>
          ) : null}
        </div>
        <div className="ev-card-action">
          <div className="ev-bar-copy">
            {paused ? (
              <>
                <p className="ev-bar-title">Sales are paused</p>
                <p className="ev-muted">Join the waitlist to hear first</p>
              </>
            ) : (
              <>
                {price !== null ? <p className="ev-from-label">From</p> : null}
                {price !== null ? (
                  <p className="ev-price">
                    <MoneyText pesewas={price} />
                  </p>
                ) : null}
                {price !== null ? <p className="ev-allin">All-in. No extra fees.</p> : null}
              </>
            )}
          </div>
          <Button ref={openerRef} className="ev-buy-btn" disabled={!enabled} onClick={openCheckout}>
            {label}
          </Button>
        </div>
      </div>
      {mountedFlow ? (
        <CheckoutFlow
          event={event}
          siteKey={siteKey}
          openerRef={openerRef}
          open={open}
          tierWindows={preview?.tierWindows}
          onClose={() => {
            setOpen(false);
            refreshHold();
          }}
        />
      ) : null}
    </div>
  );
}
