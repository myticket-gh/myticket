"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { formatCountdown, holdWarns } from "@/lib/ui/countdown";
import { ticketQuantityCap } from "@/lib/ui/quantity";
import { checkoutMessage, NO_MONEY_YET, REFUND_RULE } from "@/lib/checkout/copy";
import { PHONE_HINT } from "@/lib/checkout/phone";
import { formatCedis } from "@/lib/fees/quote";
import { tierBuyerPesewas } from "@/lib/events/price";
import type { TierWindow } from "@/lib/events/preview";
import type { PublicEvent, PublicTier } from "@/lib/events/types";

import { bindTurnstile } from "@/lib/turnstile/widget";

import { readHold, writeHold, type StoredHold } from "./hold";

type Hold = StoredHold;

function money(quote: Record<string, number | undefined> | undefined, camel: string, snake: string): string | null {
  const value = quote?.[camel] ?? quote?.[snake];
  return typeof value === "number" ? formatCedis(value) : null;
}

function keyFor(eventId: string, tierId: string, quantity: number): string {
  const storageKey = `myticket-key:${eventId}:${tierId}:${quantity}`;
  const existing = sessionStorage.getItem(storageKey);
  if (existing) return existing;
  const created = crypto.randomUUID();
  sessionStorage.setItem(storageKey, created);
  return created;
}

const CLAIM_ATTEMPT = "myticket-free-attempt";

/** One key for this submit, including a retry. A new phone or a finished claim gets a new key. */
function claimAttemptKey(fingerprint: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CLAIM_ATTEMPT) || "null") as { fingerprint?: string; key?: string } | null;
    if (saved?.fingerprint === fingerprint && saved.key && saved.key.length >= 16) return saved.key;
  } catch {
    /* A broken saved attempt starts a new one. */
  }
  const key = crypto.randomUUID();
  sessionStorage.setItem(CLAIM_ATTEMPT, JSON.stringify({ fingerprint, key }));
  return key;
}

function finishClaimAttempt() {
  sessionStorage.removeItem(CLAIM_ATTEMPT);
}

export function CheckoutFlow({
  event,
  open,
  onClose,
  siteKey: siteKeyProp,
  openerRef,
  tierWindows,
  initialTierId,
  initialQuantity,
}: {
  event: PublicEvent;
  open: boolean;
  onClose: () => void;
  siteKey?: string;
  openerRef?: RefObject<HTMLButtonElement | null>;
  tierWindows?: Record<string, TierWindow>;
  /** Client-side only. The hold is still created in this sheet. */
  initialTierId?: string;
  initialQuantity?: number;
}) {
  const [tierId, setTierId] = useState(
    event.tiers.find((item) => item.remaining > 0 && !tierWindows?.[item.id])?.id ??
      event.tiers.find((item) => item.remaining > 0)?.id ??
      event.tiers[0]?.id ??
      "",
  );
  const [quantity, setQuantity] = useState(1);
  const [hold, setHold] = useState<Hold | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneAgain, setPhoneAgain] = useState("");
  const [email, setEmail] = useState("");
  const [coupon, setCoupon] = useState("");
  const [network, setNetwork] = useState("mtn");
  const [channel, setChannel] = useState<"momo" | "card">("momo");
  const [leftMs, setLeftMs] = useState(0);
  const [announced, setAnnounced] = useState("");
  const [waiting, setWaiting] = useState<{ reference: string; mode: string } | null>(null);
  const [turnstileNonce, setTurnstileNonce] = useState(0);
  const errorId = useId();
  const siteKey = siteKeyProp || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const tier = event.tiers.find((item) => item.id === tierId);
  const free = (tier?.pricePesewas ?? 0) === 0;
  const windowed = tier ? tierWindows?.[tier.id] : undefined;
  const tierClosed = Boolean(windowed) || (tier?.remaining ?? 0) <= 0;
  const maxQty = tier ? ticketQuantityCap(tier.remaining, tier.admitsCount) : 0;

  useEffect(() => {
    setQuantity((current) => {
      if (maxQty < 1) return 0;
      if (current < 1 || current > maxQty) return 1;
      return current;
    });
  }, [maxQty]);

  useEffect(() => {
    if (!open || !initialTierId) return;
    setTierId(initialTierId);
    if (typeof initialQuantity === "number" && initialQuantity > 0) setQuantity(initialQuantity);
  }, [open, initialTierId, initialQuantity]);

  useEffect(() => {
    if (!open) return;
    const saved = readHold(event.slug);
    if (saved) setHold(saved);
  }, [open, event.slug]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const left = new Date(hold.expiresAt).getTime() - Date.now();
      setLeftMs(Math.max(0, left));
      const seconds = Math.ceil(left / 1000);
      if (seconds === 120 || seconds === 60 || seconds === 30) {
        setAnnounced(`${seconds} seconds left on this hold.`);
      }
      if (seconds <= 0) setAnnounced("That hold has ended. Choose the tickets again.");
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [hold]);

  function humanToken(): string {
    return (
      document.querySelector<HTMLTextAreaElement>("[name='cf-turnstile-response']")?.value ||
      (siteKey ? "" : "local-turnstile-ok")
    );
  }

  async function reserve(nextQty = quantity) {
    if (!tier || tierClosed) return;
    if (nextQty * tier.admitsCount > 10) {
      setError(checkoutMessage("too_many_people"));
      return;
    }
    setBusy(true);
    setError("");
    const response = await fetch("/api/checkout/hold", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        eventId: event.id,
        tierId: tier.id,
        quantity: nextQty,
        idempotencyKey: keyFor(event.id, tier.id, nextQty),
        turnstileToken: humanToken(),
      }),
    });
    const body = (await response.json()) as {
      ok?: boolean;
      message?: string;
      holdId?: string;
      orderId?: string;
      expiresAt?: string;
      buyerTotalPesewas?: number;
      quote?: Record<string, number>;
    };
    setBusy(false);
    if (!body.ok || !body.holdId || !body.orderId || !body.expiresAt) {
      setTurnstileNonce((value) => value + 1);
      setError(body.message || "Something went wrong. Try again in a moment.");
      return;
    }
    const next: Hold = {
      holdId: body.holdId,
      orderId: body.orderId,
      expiresAt: body.expiresAt,
      tierId: tier.id,
      tierName: tier.name,
      buyerTotalPesewas: body.buyerTotalPesewas ?? 0,
      quantity: nextQty,
      quote: body.quote,
    };
    writeHold(event.slug, next);
    setHold(next);
  }

  async function applyCoupon() {
    if (!hold || !coupon.trim()) return;
    setBusy(true);
    setError("");
    const response = await fetch("/api/checkout/coupon", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: hold.orderId, code: coupon }),
    });
    const body = (await response.json()) as { ok?: boolean; message?: string; buyerTotalPesewas?: number };
    setBusy(false);
    if (!body.ok) {
      setError(body.message || "That coupon isn't valid for this event.");
      return;
    }
    const next = { ...hold, buyerTotalPesewas: body.buyerTotalPesewas ?? hold.buyerTotalPesewas };
    setHold(next);
    writeHold(event.slug, next);
  }

  async function extend() {
    if (!hold) return;
    setBusy(true);
    const response = await fetch("/api/checkout/extend", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ holdId: hold.holdId }),
    });
    const body = (await response.json()) as { ok?: boolean; expiresAt?: string };
    setBusy(false);
    if (body.ok && body.expiresAt) {
      const next = { ...hold, expiresAt: body.expiresAt };
      setHold(next);
      writeHold(event.slug, next);
    }
  }

  async function pay(eventForm: FormEvent) {
    eventForm.preventDefault();
    if (!hold) return;
    setBusy(true);
    setError("");
    const token = humanToken();
    const payKey = sessionStorage.getItem(`myticket-pay:${hold.orderId}`) ?? crypto.randomUUID();
    sessionStorage.setItem(`myticket-pay:${hold.orderId}`, payKey);
    const response = await fetch("/api/checkout/pay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        orderId: hold.orderId,
        idempotencyKey: payKey,
        channel,
        network,
        name,
        phone,
        email,
        turnstileToken: token,
      }),
    });
    const body = (await response.json()) as {
      ok?: boolean;
      message?: string;
      reference?: string;
      mode?: string;
      authorizationUrl?: string;
    };
    setBusy(false);
    if (!body.ok || !body.reference) {
      setTurnstileNonce((value) => value + 1);
      setError(body.message || "Something went wrong. Try again in a moment.");
      return;
    }
    if (body.mode === "card") {
      if (!body.authorizationUrl?.startsWith("https://checkout.paystack.com/")) {
        setError("The card payment could not be opened. No charge was started.");
        return;
      }
      window.location.assign(body.authorizationUrl);
      return;
    }
    setWaiting({ reference: body.reference, mode: body.mode ?? "paystack" });
  }

  async function claim(eventForm: FormEvent) {
    eventForm.preventDefault();
    if (!tier) return;
    setBusy(true);
    setError("");
    const token = humanToken();
    const response = await fetch("/api/checkout/free", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        eventId: event.id,
        tierId: tier.id,
        quantity,
        name,
        phone,
        phoneAgain,
        idempotencyKey: claimAttemptKey(`${event.id}|${tier.id}|${quantity}|${phone}|${name}`),
        turnstileToken: token,
      }),
    });
    const body = (await response.json()) as { ok?: boolean; message?: string; reference?: string };
    setBusy(false);
    if (!body.ok || !body.reference) {
      setTurnstileNonce((value) => value + 1);
      setError(body.message || "Something went wrong. Try again in a moment.");
      return;
    }
    finishClaimAttempt();
    window.location.assign(`/c/${body.reference}`);
  }

  async function simulate() {
    if (!waiting) return;
    setBusy(true);
    const response = await fetch("/api/checkout/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reference: waiting.reference }),
    });
    const body = (await response.json()) as { ok?: boolean };
    setBusy(false);
    if (body.ok) window.location.assign(`/c/${waiting.reference}`);
  }

  useEffect(() => {
    if (!waiting || waiting.mode === "local-stub") return;
    let stop = false;
    const look = async () => {
      const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(waiting.reference)}`);
      if (stop || !response.ok) return;
      const body = (await response.json()) as { paymentStatus?: string; orderStatus?: string };
      const pending = body.paymentStatus === "pending" || body.orderStatus === "pending_payment";
      if (!pending && body.paymentStatus) window.location.assign(`/c/${waiting.reference}`);
    };
    void look();
    const id = window.setInterval(() => void look(), 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [waiting]);

  const clock = formatCountdown(leftMs);

  return (
    <BottomSheet open={open} onClose={onClose} title={hold ? "Checkout" : free ? "Free ticket" : "Choose tickets"} openerRef={openerRef}>
      {error ? (
        <p id={errorId} className="note note-danger" role="alert">
          {error}
        </p>
      ) : null}
      <p className="visually-hidden" aria-live="polite">
        {announced}
      </p>
      {!hold && !waiting ? (
        <form
          className="form-stack"
          onSubmit={(eventForm) => {
            if (free) void claim(eventForm);
            else {
              eventForm.preventDefault();
              void reserve();
            }
          }}
        >
          <div className="sheet-scroll">
          <fieldset className="ev-tier-list">
            <legend className="sc-sr">Choose tickets</legend>
            {event.tiers.map((item) => (
              <TierChoice
                key={item.id}
                item={item}
                windowed={tierWindows?.[item.id]}
                checked={tierId === item.id}
                onSelect={() => {
                  setTierId(item.id);
                  setQuantity(1);
                }}
              />
            ))}
          </fieldset>
          <p className="ev-muted">Prices include all fees</p>
          <QuantityStepper
            value={quantity}
            min={maxQty < 1 ? 0 : 1}
            max={Math.max(maxQty, 0)}
            onChange={setQuantity}
          />
          {tier && tier.admitsCount > 1 ? <p className="ev-muted">{checkoutMessage("too_many_people")}</p> : null}
          {windowed === "upcoming" || windowed === "ended" ? (
            <p className="ev-copy" role="status">
              {checkoutMessage("not_on_sale")}
            </p>
          ) : null}
          {free ? (
            <>
              <FreeFields
                name={name}
                setName={setName}
                phone={phone}
                setPhone={setPhone}
                phoneAgain={phoneAgain}
                setPhoneAgain={setPhoneAgain}
                errorId={errorId}
              />
              <Turnstile siteKey={siteKey} resetKey={turnstileNonce} />
            </>
          ) : (
            <Turnstile siteKey={siteKey} resetKey={turnstileNonce} />
          )}
          </div>
          {free ? (
            <div className="sheet-action">
              <Button className="btn-primary" type="submit" busy={busy} disabled={tierClosed}>
                Claim free ticket
              </Button>
            </div>
          ) : (
            <div className="sheet-action">
              <Button className="btn-primary" type="submit" busy={busy} disabled={!tier || tierClosed || maxQty < 1}>
                Continue
              </Button>
            </div>
          )}
        </form>
      ) : null}
      {hold && !waiting ? (
        <form className="form-stack" onSubmit={pay}>
          <div className="sheet-scroll">
          <p>
            <span className="timer" aria-label="Time left on this hold">
              {clock}
            </span>{" "}
            left on {hold.tierName}. Closing this panel keeps the hold.
          </p>
          {holdWarns(leftMs) ? (
            <>
              <p role="status">Less than 2 minutes left. You can add 5 minutes once.</p>
              <button className="btn btn-quiet" type="button" onClick={() => void extend()} disabled={busy}>
                Add 5 minutes
              </button>
            </>
          ) : null}
          <p className="price">{formatCedis(hold.buyerTotalPesewas)} all in</p>
          <ul>
            {money(hold.quote, "ticketPesewas", "ticket_pesewas") ? <li>Tickets {money(hold.quote, "ticketPesewas", "ticket_pesewas")}</li> : null}
            {money(hold.quote, "bookingFeePesewas", "booking_fee_pesewas") ? <li>Booking fee {money(hold.quote, "bookingFeePesewas", "booking_fee_pesewas")}</li> : null}
            {money(hold.quote, "paymentFeePesewas", "payment_fee_pesewas") ? <li>Payment fee {money(hold.quote, "paymentFeePesewas", "payment_fee_pesewas")}</li> : null}
          </ul>
          <p>{NO_MONEY_YET}</p>
          <p>{REFUND_RULE}</p>
          <GuestFields name={name} setName={setName} phone={phone} setPhone={setPhone} email={email} setEmail={setEmail} errorId={errorId} />
          <label>
            Coupon
            <input value={coupon} onChange={(event) => setCoupon(event.target.value)} autoComplete="off" aria-label="Coupon code" />
          </label>
          <button className="btn btn-quiet" type="button" onClick={() => void applyCoupon()} disabled={busy || !coupon.trim()}>
            Apply coupon
          </button>
          <fieldset>
            <legend>How do you want to pay?</legend>
            <label className="choice">
              <input type="radio" name="channel" checked={channel === "momo"} onChange={() => setChannel("momo")} />
              Mobile Money
            </label>
            <label className="choice">
              <input type="radio" name="channel" checked={channel === "card"} onChange={() => setChannel("card")} />
              Card
            </label>
          </fieldset>
          {channel === "momo" ? (
            <fieldset>
              <legend>Network</legend>
              {(
                [
                  ["mtn", "MTN"],
                  ["telecel", "Telecel"],
                  ["at", "AT Money"],
                ] as const
              ).map(([value, label]) => (
                <label className="choice" key={value}>
                  <input type="radio" name="network" value={value} checked={network === value} onChange={() => setNetwork(value)} />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : null}
          <Turnstile siteKey={siteKey} resetKey={turnstileNonce} />
          </div>
          <div className="sheet-action">
            <button className="btn btn-primary" type="submit" disabled={busy} aria-busy={busy}>
              Pay {formatCedis(hold.buyerTotalPesewas)}
            </button>
          </div>
        </form>
      ) : null}
      {waiting ? (
        <div className="form-stack">
          <h3>Waiting for Mobile Money</h3>
          <p>About 3 minutes to approve.</p>
          {network === "mtn" ? (
            <p>Approve the prompt on your phone, or dial *170#, then My Wallet, then My Approvals.</p>
          ) : (
            <p>Approve the prompt on your phone. The exact steps for this network still need confirming.</p>
          )}
          {waiting.mode === "local-stub" ? (
            <>
              <p className="note note-warn">This is a test payment on this computer. No money moves.</p>
              <button className="btn btn-primary" type="button" onClick={() => void simulate()} disabled={busy} aria-busy={busy}>
                Mark test payment successful
              </button>
            </>
          ) : (
            <p>Keep this page open. This page checks the payment again every few seconds.</p>
          )}
        </div>
      ) : null}
    </BottomSheet>
  );
}

function tierMeta(item: PublicTier, windowed: TierWindow | undefined): string {
  if (windowed === "upcoming") return "Not on sale yet";
  if (windowed === "ended") return "Sale ended for this type";
  if (item.remaining === 0) return "Sold out";
  if (item.admitsCount > 1) return `Admits ${item.admitsCount}`;
  return "All fees included";
}

function TierChoice({
  item,
  windowed,
  checked,
  onSelect,
}: {
  item: PublicTier;
  windowed?: TierWindow;
  checked: boolean;
  onSelect: () => void;
}) {
  const closed = Boolean(windowed) || item.remaining === 0;
  return (
    <label className="ev-tier">
      <input type="radio" name="tier" value={item.id} checked={checked} disabled={closed} onChange={onSelect} />
      <span className="sc-tier-name">{item.name}</span>
      <span className="sc-tier-meta">{tierMeta(item, windowed)}</span>
      <MoneyText pesewas={tierBuyerPesewas(item)} />
    </label>
  );
}

function FreeFields({
  name,
  setName,
  phone,
  setPhone,
  phoneAgain,
  setPhoneAgain,
  errorId,
}: {
  name: string;
  setName: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  phoneAgain: string;
  setPhoneAgain: (value: string) => void;
  errorId: string;
}) {
  const hint = useId();
  return (
    <>
      <div className="sc-field">
        <label className="sc-field-label" htmlFor="free-name">
          Name on ticket
        </label>
        <input
          id="free-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          maxLength={60}
          required
          aria-describedby={errorId}
        />
      </div>
      <div className="sc-field">
        <label className="sc-field-label" htmlFor="free-phone">
          Phone
        </label>
        <input
          id="free-phone"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          autoComplete="tel"
          inputMode="tel"
          required
          aria-describedby={hint}
        />
      </div>
      <p id={hint} className="ev-muted">
        {PHONE_HINT}
      </p>
      <div className="sc-field">
        <label className="sc-field-label" htmlFor="free-phone-again">
          Type the phone number again
        </label>
        <input
          id="free-phone-again"
          value={phoneAgain}
          onChange={(event) => setPhoneAgain(event.target.value)}
          autoComplete="tel"
          inputMode="tel"
          required
          aria-describedby={errorId}
        />
      </div>
      <p className="ev-muted">WhatsApp confirmation comes in a later update. For now, type the number twice.</p>
    </>
  );
}

function GuestFields({
  name,
  setName,
  phone,
  setPhone,
  email,
  setEmail,
  free,
  errorId,
}: {
  name: string;
  setName: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
  free?: boolean;
  errorId: string;
}) {
  const hint = useId();
  return (
    <>
      <label>
        Name on ticket
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={60} required aria-describedby={errorId} />
      </label>
      <label>
        Phone
        <input value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" required aria-describedby={hint} />
      </label>
      <p id={hint} className="meta">
        {PHONE_HINT}
      </p>
      {free ? null : (
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" required aria-describedby={errorId} />
        </label>
      )}
    </>
  );
}

function Turnstile({ siteKey, resetKey }: { siteKey: string | undefined; resetKey: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !host.current) return;
    let cancel = false;
    let bound: { remove: () => void } | null = null;
    const mount = () => {
      const api = window.turnstile;
      if (cancel || bound || !api || !host.current) return;
      bound = bindTurnstile(host.current, siteKey, api);
    };
    const script = ensureTurnstileScript(mount);
    if (window.turnstile) mount();
    return () => {
      cancel = true;
      script?.removeEventListener("load", mount);
      bound?.remove();
    };
  }, [siteKey, resetKey]);
  if (!siteKey) return null;
  return <div ref={host} className="cf-turnstile" />;
}

function ensureTurnstileScript(onReady: () => void): HTMLScriptElement | null {
  const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
  if (existing) {
    if (!window.turnstile) existing.addEventListener("load", onReady);
    return existing;
  }
  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.dataset.turnstile = "true";
  script.addEventListener("load", onReady);
  document.head.appendChild(script);
  return script;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: unknown,
        options: { sitekey: string; "expired-callback"?: () => void; "error-callback"?: () => void },
      ) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}
