"use client";

import { useEffect, useState } from "react";

import { EventShell } from "@/components/event/EventShell";
import { BuyerSheet } from "@/components/ticket/BuyerSheet";
import { CheckIcon, PlusIcon, ShareIcon } from "@/components/ticket/icons";
import { Button } from "@/components/ui/Button";
import { PAY_COPY } from "@/lib/checkout/copy";
import { cardReturnPhase } from "@/lib/checkout/pay-ui";
import type { PassPayload } from "@/lib/tickets/pass";
import { passStorageKey, writePassCache } from "@/lib/tickets/pass-cache";
import { ghanaWhenShort, liveWallet, multiDaySpan, walletPlatform, type WalletPlatform } from "@/lib/tickets/pass-ui";
import { readTicketPayment, rememberTicketPayment } from "@/lib/tickets/stored-payment";

import { ConfirmView, type ConfirmKind, type ConfirmModel } from "./ConfirmView";

type Status = {
  found: boolean;
  offline?: boolean;
  paymentStatus?: string;
  result?: string;
  outcome?: string | null;
  orderStatus?: string;
  title?: string;
  buyerName?: string;
  buyerTotalPesewas?: number;
  slug?: string;
};

type Card = {
  tierName?: string;
  whenShort?: string;
  venue?: string;
  count?: number;
  walletUrl?: string | null;
  multiDay?: boolean;
};

const HOME_TIP = "myticket-home-tip";

function storedPass(reference: string): { title?: string; buyerName?: string } | null {
  try {
    const raw = localStorage.getItem(passStorageKey(reference));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: string; tickets?: Array<{ holderName?: string }> };
    if (!parsed.tickets?.length) return null;
    return { title: parsed.title, buyerName: parsed.tickets[0]?.holderName };
  } catch {
    return null;
  }
}

export function Confirmation({ reference }: { reference: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [pendingSince, setPendingSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [card, setCard] = useState<Card | null>(null);
  const [platform, setPlatform] = useState<WalletPlatform>("desktop");
  const [homeTip, setHomeTip] = useState(false);

  useEffect(() => {
    const agent = navigator.userAgent;
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    const next = walletPlatform(agent, wide);
    setPlatform(next);
    if ((next === "ios" || next === "android") && localStorage.getItem(HOME_TIP) !== "dismissed") setHomeTip(true);
  }, []);

  useEffect(() => {
    let stop = false;
    let pending = true;
    function showCachedPass(): boolean {
      const cached = storedPass(reference);
      if (!cached) return false;
      const payment = readTicketPayment(reference);
      setStatus({
        found: true,
        paymentStatus: payment?.paymentStatus ?? "verified",
        outcome: payment?.outcome ?? undefined,
        result: payment?.result ?? undefined,
        buyerTotalPesewas: payment?.buyerTotalPesewas ?? undefined,
        title: payment?.title ?? cached.title,
        buyerName: payment?.buyerName ?? cached.buyerName,
        slug: payment?.slug,
      });
      pending = false;
      return true;
    }
    async function load() {
      try {
        const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`);
        if (stop) return;
        if (!response.ok) {
          if (showCachedPass()) return;
          setStatus({ found: false });
          pending = false;
          return;
        }
        const body = (await response.json()) as Status;
        const waiting = body.paymentStatus === "pending" || body.orderStatus === "pending_payment";
        if (body.found && !waiting) {
          rememberTicketPayment(reference, {
            outcome: body.outcome ?? null,
            result: body.result ?? null,
            buyerTotalPesewas: typeof body.buyerTotalPesewas === "number" ? body.buyerTotalPesewas : null,
            paymentStatus: body.paymentStatus,
            title: body.title,
            buyerName: body.buyerName,
            slug: body.slug,
          });
        }
        setStatus(body);
        pending = waiting;
        if (waiting) setPendingSince((current) => current ?? Date.now());
        else setPendingSince(null);
      } catch {
        if (stop) return;
        if (showCachedPass()) return;
        setStatus({ found: false, offline: true });
        pending = false;
      }
    }
    void load();
    const id = window.setInterval(() => {
      if (pending) void load();
    }, 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [reference, reloadKey]);

  const pending = status ? status.paymentStatus === "pending" || status.orderStatus === "pending_payment" : false;

  useEffect(() => {
    if (!pending || pendingSince == null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pending, pendingSince]);

  useEffect(() => {
    if (!status?.found || pending) return;
    const late = status.result === "late_refund" || status.outcome === "late_refund";
    const duplicate = status.result === "duplicate_refund";
    if (late || duplicate) return;
    let stop = false;
    async function loadPass() {
      try {
        const response = await fetch("/api/tickets/pass", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference }),
        });
        if (!response.ok || stop) return;
        const body = (await response.json()) as PassPayload;
        const offsetMs = body.serverNow - Date.now();
        writePassCache(passStorageKey(reference), { ...body, offsetMs });
        document.documentElement.dataset.passCached = "true";
        if (stop) return;
        const span = multiDaySpan(body.startsAt, body.endsAt);
        setCard({
          tierName: body.tierName,
          whenShort: ghanaWhenShort(body.startsAt),
          venue: body.venue,
          count: body.tickets.length,
          walletUrl: body.tickets.find((ticket) => ticket.googleWalletUrl)?.googleWalletUrl ?? null,
          multiDay: span != null,
        });
      } catch {
        /* The ticket page reads the same cache when the network returns. */
      }
    }
    void loadPass();
    return () => {
      stop = true;
    };
  }, [pending, reference, status]);

  if (!status) {
    return (
      <main className="hm-root screen ck-status">
        <h1>{PAY_COPY.checking}</h1>
        <p>{PAY_COPY.checkingSoon}</p>
      </main>
    );
  }

  if (!status.found) {
    return (
      <main className="hm-root screen ck-status">
        <h1>{status.offline ? PAY_COPY.offlineConfirm : PAY_COPY.missingConfirm}</h1>
        <p>{status.offline ? PAY_COPY.offlineBody : PAY_COPY.missingBody}</p>
      </main>
    );
  }

  const late = status.result === "late_refund" || status.outcome === "late_refund";
  const duplicate = status.result === "duplicate_refund";
  const free = status.outcome === "free" || status.result === "free";
  const latePaid = status.outcome === "late_paid";

  if (pending) {
    return (
      <main className="hm-root screen ck-status">
        {cardReturnPhase(pendingSince == null ? 0 : now - pendingSince, true) === "still" ? (
          <>
            <h1>{PAY_COPY.stillCard}</h1>
            <p className="sc-sr" role="status">
              {PAY_COPY.stillCard}
            </p>
            <Button type="button" onClick={() => setReloadKey((value) => value + 1)}>
              {PAY_COPY.checkAgain}
            </Button>
          </>
        ) : (
          <>
            <h1>{PAY_COPY.checking}</h1>
            <p>{PAY_COPY.checkingSoon}</p>
          </>
        )}
      </main>
    );
  }

  const kind: ConfirmKind = duplicate ? "duplicate" : late ? "late_refund" : latePaid ? "late_paid" : free ? "free" : "paid";
  const wallet = liveWallet(platform, card?.walletUrl ?? null, card?.multiDay === true);
  const model: ConfirmModel = {
    kind,
    buyerName: status.buyerName,
    title: status.title,
    tierName: card?.tierName,
    whenShort: card?.whenShort,
    venue: card?.venue,
    count: card?.count ?? 1,
    totalPesewas: status.buyerTotalPesewas,
    slug: status.slug,
    ticketHref: `/c/${reference}/ticket`,
    wallet: wallet ? { label: wallet.label, href: wallet.href } : null,
    saved: true,
  };

  return (
    <EventShell>
      <main className="cf-page" data-buyer-screen={kind === "late_paid" ? "s06L" : kind === "late_refund" ? "s06R" : kind}>
        <ConfirmView model={model} />
        {homeTip && (kind === "paid" || kind === "free" || kind === "late_paid") ? (
          <HomeTip
            platform={platform}
            onClose={() => {
              localStorage.setItem(HOME_TIP, "dismissed");
              setHomeTip(false);
            }}
          />
        ) : null}
      </main>
    </EventShell>
  );
}

function HomeTip({ platform, onClose }: { platform: WalletPlatform; onClose: () => void }) {
  const android = platform === "android";
  return (
    <BuyerSheet title="Keep My Ticket one tap away" onClose={onClose}>
      <p className="by-muted">
        {android
          ? "Install it to open your tickets like an app. It takes no space to speak of."
          : "Add it to your Home Screen to open your tickets like an app."}
      </p>
      {android ? (
        <>
          <div className="by-step">
            <PlusIcon />
            <span>
              Tap <b>Install</b> below, then <b>Install</b> again in Chrome.
            </span>
          </div>
          <div className="by-step">
            <CheckIcon size={18} />
            <span>Your tickets open from the home screen, even with no internet.</span>
          </div>
        </>
      ) : (
        <>
          <div className="by-step">
            <ShareIcon />
            <span>
              Tap <b>Share</b> at the bottom of Safari.
            </span>
          </div>
          <div className="by-step">
            <PlusIcon />
            <span>
              Scroll and tap <b>Add to Home Screen</b>.
            </span>
          </div>
          <div className="by-step">
            <CheckIcon size={18} />
            <span>
              Tap <b>Add</b>. Your tickets open from the icon, even offline.
            </span>
          </div>
        </>
      )}
      <div className="by-foot">
        {android ? (
          <button type="button" className="cf-btn cf-btn-primary" onClick={onClose}>
            Install
          </button>
        ) : null}
        <button type="button" className="cf-btn cf-btn-quiet" onClick={onClose}>
          Not now
        </button>
      </div>
    </BuyerSheet>
  );
}
