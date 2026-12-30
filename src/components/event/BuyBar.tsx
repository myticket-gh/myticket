"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import type { EventPreview } from "@/lib/events/preview";
import { formatCedis } from "@/lib/fees/quote";
import { tierBuyerPesewas } from "@/lib/events/price";
import { blockReason, buyEnabled, buyLabel, type BlockReason } from "@/lib/events/page-state";
import type { PublicEvent } from "@/lib/events/types";
import { formatCountdown } from "@/lib/ui/countdown";
import { ticketQuantityCap } from "@/lib/ui/quantity";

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

function holdLead(quantity: number | undefined, time: string): string {
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
    return `Your tickets are held for ${time}.`;
  }
  const noun = quantity === 1 ? "ticket" : "tickets";
  return `${quantity} ${noun} held for ${time}.`;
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
  const [qty, setQty] = useState<Record<string, number>>({});
  const [tierNote, setTierNote] = useState("");
  const [pick, setPick] = useState<{ tierId: string; quantity: number } | null>(null);
  const phoneRef = useRef<HTMLButtonElement>(null);
  const deskRef = useRef<HTMLButtonElement>(null);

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
    const tick = () => {
      const remaining = new Date(hold.expiresAt).getTime() - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0) {
        setHold(null);
        return;
      }
      setLeft(remaining);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [hold]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const bar = document.querySelector(".ev-card-action");
    const apply = () => {
      if (!(bar instanceof HTMLElement) || getComputedStyle(bar).position !== "fixed") {
        root.style.setProperty("--ev-bar-live", "0px");
        return;
      }
      root.style.setProperty("--ev-bar-live", `${bar.getBoundingClientRect().height}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    if (bar instanceof HTMLElement) observer.observe(bar);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--ev-bar-live");
    };
  }, []);

  useEffect(() => {
    const coverTop = () => {
      const bar = document.querySelector(".ev-card-action");
      if (!(bar instanceof HTMLElement) || getComputedStyle(bar).position !== "fixed") return null;
      if (bar.getClientRects().length === 0) return null;
      let top = bar.getBoundingClientRect().top;
      const banner = document.querySelector(".mt-consent");
      if (banner instanceof HTMLElement && banner.getClientRects().length > 0) {
        top = Math.min(top, banner.getBoundingClientRect().top);
      }
      return top;
    };
    const nudge = (target: HTMLElement) => {
      if (!target.isConnected || document.activeElement !== target) return;
      if (target.closest(".ev-card-action, [role='dialog'], .ck-pending-page")) return;
      const top = coverTop();
      if (top == null) return;
      const item = target.getBoundingClientRect();
      if (item.height <= 0 || item.bottom <= top + 1) return;
      window.scrollBy(0, item.bottom - top + 8);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      // The browser's own focus scroll can land a control under the bar or
      // the consent banner after this event. Correct once now and again after that scroll.
      nudge(target);
      requestAnimationFrame(() => requestAnimationFrame(() => nudge(target)));
    };
    const onWindowBlur = () => {
      const check = () => {
        const active = document.activeElement;
        if (active instanceof HTMLIFrameElement) nudge(active);
      };
      check();
      requestAnimationFrame(() => requestAnimationFrame(check));
    };
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, []);

  function refreshHold() {
    setHold(readHold(event.slug));
  }

  function openCheckout() {
    if (!enabled) return;
    if (reason === "waitlist_offer") {
      setJoined(true);
      return;
    }
    setPick(null);
    refreshHold();
    setMountedFlow(true);
    setOpen(true);
  }

  function chooseTier(tierId: string, name: string) {
    setQty({ [tierId]: 1 });
    setTierNote(`${name} selected, quantity 1.`);
  }

  function changeTierQty(tierId: string, name: string, next: number, cap: number) {
    if (next < 1) {
      setQty({});
      setTierNote(`${name} removed.`);
      return;
    }
    const count = Math.min(next, cap);
    setQty({ [tierId]: count });
    setTierNote(`${name}, quantity ${count}.`);
  }

  const chosen = event.tiers.flatMap((tier) => {
    const count = qty[tier.id] ?? 0;
    return count > 0 ? [{ tier, count }] : [];
  });
  const total = chosen.reduce((sum, item) => sum + tierBuyerPesewas(item.tier) * item.count, 0);

  function openDesktop() {
    if (!enabled || chosen.length === 0) return;
    if (reason === "waitlist_offer") {
      setJoined(true);
      return;
    }
    setPick({ tierId: chosen[0].tier.id, quantity: chosen[0].count });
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
            <strong>{holdLead(hold.quantity, formatCountdown(left))}</strong> Finish before the timer ends.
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
            <>
            <p className="ev-tier-live" aria-live="polite">
              {tierNote}
            </p>
            <ul className="ev-desk-tiers">
              {event.tiers.map((tier) => {
                const count = qty[tier.id] ?? 0;
                const soldOut = tier.remaining === 0;
                const cap = ticketQuantityCap(tier.remaining, tier.admitsCount);
                return (
                  <li className={soldOut ? "ev-desk-tier is-out" : count > 0 ? "ev-desk-tier is-on" : "ev-desk-tier"} key={tier.id}>
                    <span className="ev-desk-tier-copy">
                      <span className="ev-desk-tier-name">{tier.name}</span>
                      {tier.admitsCount > 1 ? <span className="ev-muted">Admits {tier.admitsCount}</span> : null}
                    </span>
                    <MoneyText pesewas={tierBuyerPesewas(tier)} />
                    {soldOut ? <span className="ev-badge">Sold out</span> : null}
                    {!soldOut && enabled && count > 0 ? (
                      <div className="ev-step" role="group" aria-label={`${tier.name} quantity`}>
                        <button type="button" aria-label={`Remove one ${tier.name}`} onClick={() => changeTierQty(tier.id, tier.name, count - 1, cap)}>
                          −
                        </button>
                        <span>{count}</span>
                        <button
                          type="button"
                          aria-label={`Add one ${tier.name}`}
                          disabled={count >= cap}
                          onClick={() => changeTierQty(tier.id, tier.name, count + 1, cap)}
                        >
                          +
                        </button>
                      </div>
                    ) : null}
                    {!soldOut && enabled && count === 0 ? (
                      <button type="button" className="ev-add" disabled={!enabled} aria-label={`Add one ${tier.name}`} onClick={() => chooseTier(tier.id, tier.name)}>
                        <span>Add</span>
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            </>
          ) : null}
          {event.displayOnly && typeof event.listPricePesewas === "number" && event.tiers.length === 0 ? (
            <p className="ev-desk-tier">
              <span className="ev-desk-tier-name">Price</span>
              <MoneyText pesewas={event.listPricePesewas} from={Boolean(event.listFrom)} />
            </p>
          ) : null}
        </div>
        <div className="ev-card-action">
          <div className="ev-bar-copy ev-bar-phone">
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
          <div className="ev-bar-copy ev-bar-desk">
            {paused ? (
              <>
                <p className="ev-bar-title">Sales are paused</p>
                <p className="ev-muted">Join the waitlist to hear first</p>
              </>
            ) : (
              <>
                <p className="ev-price">{formatCedis(total)}</p>
                <p className="ev-allin">All-in. No extra fees.</p>
              </>
            )}
          </div>
          <Button ref={phoneRef} className={paused ? "ev-buy-btn ev-buy-phone is-narrow" : "ev-buy-btn ev-buy-phone"} disabled={!enabled} onClick={openCheckout}>
            {label}
          </Button>
          <Button
            ref={deskRef}
            className={paused ? "ev-buy-btn ev-buy-desk is-narrow" : "ev-buy-btn ev-buy-desk"}
            disabled={!enabled || (reason === "open" && chosen.length === 0)}
            onClick={openDesktop}
          >
            {reason === "open" ? "Continue" : label}
          </Button>
        </div>
      </div>
      {mountedFlow ? (
        <CheckoutFlow
          event={event}
          siteKey={siteKey}
          openerRef={pick ? deskRef : phoneRef}
          initialTierId={pick?.tierId}
          initialQuantity={pick?.quantity}
          open={open}
          tierWindows={preview?.tierWindows}
          previewId={preview?.checkout}
          onClose={() => {
            setOpen(false);
            refreshHold();
          }}
        />
      ) : null}
    </div>
  );
}
