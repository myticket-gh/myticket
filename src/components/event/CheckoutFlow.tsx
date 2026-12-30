"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { ticketQuantityCap } from "@/lib/ui/quantity";
import { CheckoutPay } from "@/components/checkout/CheckoutPay";
import { PreviewPay } from "@/components/checkout/preview-pay";
import { checkoutMessage, extendMessage, EXTEND_COPY, PAY_COPY } from "@/lib/checkout/copy";
import { PHONE_HINT } from "@/lib/checkout/phone";
import {
  classifyPayProblem,
  livePayScreen,
  paystackCheckoutUrl,
  orderTotalPesewas,
  priceLines,
  promptAnnouncement,
  promptRemaining,
  statusPollRuns,
  type CheckoutPreviewId,
  type PayNetwork,
  type PayProblem,
} from "@/lib/checkout/pay-ui";
import { tierBuyerPesewas } from "@/lib/events/price";
import { ghanaWhen } from "@/lib/events/when";
import type { TierWindow } from "@/lib/events/preview";
import type { PublicEvent, PublicTier } from "@/lib/events/types";
import { holdWarns } from "@/lib/ui/countdown";

import { bindTurnstile } from "@/lib/turnstile/widget";

import { dropHeldCheckout, payAttemptKey, readHold, reserveStorageKey, writeHold, type StoredHold } from "./hold";

type Hold = StoredHold;

function keyFor(eventId: string, tierId: string, quantity: number): string {
  const storageKey = reserveStorageKey(eventId, tierId, quantity);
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
  previewId,
  initialTierId,
  initialQuantity,
}: {
  event: PublicEvent;
  open: boolean;
  onClose: () => void;
  siteKey?: string;
  openerRef?: RefObject<HTMLButtonElement | null>;
  tierWindows?: Record<string, TierWindow>;
  previewId?: CheckoutPreviewId;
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
  const [now, setNow] = useState(() => Date.now());
  const [announced, setAnnounced] = useState("");
  const [waiting, setWaiting] = useState<{ reference: string; mode: string } | null>(null);
  const [turnstileNonce, setTurnstileNonce] = useState(0);
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [extendNote, setExtendNote] = useState("");
  const [fieldError, setFieldError] = useState<{ name?: string; phone?: string; email?: string }>({});
  const [problem, setProblem] = useState<PayProblem | null>(null);
  const [replayNotice, setReplayNotice] = useState(false);
  const [promptStarted, setPromptStarted] = useState<number | null>(null);
  const [promptSaid, setPromptSaid] = useState("");
  const [statusPending, setStatusPending] = useState(true);
  const [payBusy, setPayBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const lastPay = useRef<Record<string, string> | null>(null);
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
    if (!open || previewId) return;
    const saved = readHold(event.slug);
    if (saved) setHold(saved);
  }, [open, event.slug, previewId]);

  useEffect(() => {
    if (previewId || (!hold && !waiting)) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [hold, waiting, previewId]);

  const leftMs = hold ? Math.max(0, new Date(hold.expiresAt).getTime() - now) : 0;
  const promptLeft = promptStarted == null ? 180_000 : promptRemaining(promptStarted, now);
  const promptEnded = promptStarted != null && promptLeft <= 0;
  const holdEnded = Boolean(hold) && leftMs <= 0;
  const pollStatus = statusPollRuns({
    open,
    waiting: Boolean(waiting),
    localStub: waiting?.mode === "local-stub",
    promptEnded,
    holdEnded,
  });

  useEffect(() => {
    if (!hold) return;
    const seconds = Math.ceil(leftMs / 1000);
    if (seconds === 120 || seconds === 60 || seconds === 30) {
      setAnnounced(`${seconds} seconds left on this hold.`);
    }
    if (seconds <= 0) setAnnounced(PAY_COPY.holdEnded);
  }, [hold, leftMs]);

  useEffect(() => {
    const note = promptAnnouncement(promptLeft);
    if (note) setPromptSaid(note);
  }, [promptLeft]);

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
    type HoldResponse = {
      ok?: boolean;
      message?: string;
      holdId?: string;
      orderId?: string;
      expiresAt?: string;
      buyerTotalPesewas?: number;
      quote?: Record<string, number>;
    };
    let body: HoldResponse | null = null;
    try {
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
      body = (await response.json()) as HoldResponse;
    } catch {
      body = null;
    } finally {
      setBusy(false);
    }
    if (!body?.ok || !body.holdId || !body.orderId || !body.expiresAt) {
      setTurnstileNonce((value) => value + 1);
      setError(body?.message || "Something went wrong. Try again in a moment.");
      return;
    }
    const next: Hold = {
      holdId: body.holdId,
      orderId: body.orderId,
      expiresAt: body.expiresAt,
      tierId: tier.id,
      tierName: tier.name,
      quantity: nextQty,
      buyerTotalPesewas: orderTotalPesewas(body) ?? 0,
      quote: body.quote,
    };
    writeHold(event.slug, next);
    setHold(next);
    setEditing(false);
  }

  async function applyCoupon() {
    if (!hold || !coupon.trim()) return;
    setBusy(true);
    setCouponError("");
    setProblem(null);
    try {
      const response = await fetch("/api/checkout/coupon", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: hold.orderId, code: coupon }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
        buyerTotalPesewas?: number;
        buyer_total_pesewas?: number;
        quote?: { buyerTotalPesewas?: number; buyer_total_pesewas?: number } | null;
      };
      setBusy(false);
      if (response.status === 429 || response.status === 503) {
        setProblem(classifyPayProblem({ status: response.status, error: body.error }));
        return;
      }
      if (!body.ok) {
        setCouponError(checkoutMessage(body.error));
        return;
      }
      const total = orderTotalPesewas(body);
      const next = {
        ...hold,
        buyerTotalPesewas: total ?? hold.buyerTotalPesewas,
        couponCode: body.code || coupon.trim(),
      };
      setHold(next);
      writeHold(event.slug, next);
      if ((total ?? next.buyerTotalPesewas) === 0) setCouponOpen(false);
    } catch {
      setBusy(false);
      setProblem(classifyPayProblem({ status: 0 }));
    }
  }

  async function extend() {
    if (!hold) return;
    setBusy(true);
    setExtendNote("");
    try {
      const response = await fetch("/api/checkout/extend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ holdId: hold.holdId }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string; expiresAt?: string };
      setBusy(false);
      if (response.status === 429 || response.status === 503) {
        setProblem(classifyPayProblem({ status: response.status, error: body.error }));
        return;
      }
      if (body.ok && body.expiresAt) {
        const next = { ...hold, expiresAt: body.expiresAt };
        setHold(next);
        writeHold(event.slug, next);
        setNow(Date.now());
        return;
      }
      if (body.error === "not_active") {
        setProblem({ kind: "ended" });
        return;
      }
      setExtendNote(extendMessage(body.error));
    } catch {
      setBusy(false);
      setProblem(classifyPayProblem({ status: 0 }));
    }
  }

  async function submitPay(payload: Record<string, string>) {
    if (!hold) return;
    lastPay.current = payload;
    setBusy(true);
    setPayBusy(true);
    setError("");
    setProblem(null);
    setFieldError({});
    const payKey = payAttemptKey(sessionStorage, hold.orderId, () => crypto.randomUUID());
    let response: Response;
    try {
      response = await fetch("/api/checkout/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, idempotencyKey: payKey, turnstileToken: humanToken() }),
      });
    } catch {
      setBusy(false);
      setPayBusy(false);
      setProblem(classifyPayProblem({ status: 0 }));
      return;
    }
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      reference?: string;
      mode?: string;
      authorizationUrl?: string;
      replay?: boolean;
    };
    setBusy(false);
    setPayBusy(false);
    if (!response.ok || !body.ok || !body.reference) {
      const next = classifyPayProblem({ status: response.ok ? 422 : response.status, error: body.error });
      setTurnstileNonce((value) => value + 1);
      if (next.kind === "field") {
        setFieldError({ [next.field]: next.message });
        return;
      }
      setProblem(next);
      return;
    }
    if (body.mode === "card") {
      const url = paystackCheckoutUrl(body.authorizationUrl);
      if (!url) {
        setProblem({ kind: "alert", message: PAY_COPY.cardClosed });
        return;
      }
      window.location.assign(url);
      return;
    }
    if (body.mode === "local-stub") {
      setWaiting({ reference: body.reference, mode: "local-stub" });
      return;
    }
    setPromptStarted(Date.now());
    setReplayNotice(body.replay === true);
    setStatusPending(true);
    setWaiting({ reference: body.reference, mode: body.mode ?? "paystack" });
  }

  function sendPay() {
    if (!hold || hold.buyerTotalPesewas === 0) return;
    void submitPay({
      orderId: hold.orderId,
      channel,
      network,
      name,
      phone,
      email,
    });
  }

  function startAgain() {
    if (hold) {
      dropHeldCheckout(sessionStorage, {
        slug: event.slug,
        eventId: event.id,
        tierId: hold.tierId,
        quantity: hold.quantity ?? quantity,
        orderId: hold.orderId,
      });
    }
    setHold(null);
    setWaiting(null);
    setProblem(null);
    setError("");
    setCoupon("");
    setCouponOpen(false);
    setCouponError("");
    setExtendNote("");
    setFieldError({});
    setReplayNotice(false);
    setPromptStarted(null);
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
    if (!pollStatus || !waiting) return;
    let stop = false;
    const reference = waiting.reference;
    const look = async () => {
      try {
        const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`);
        if (stop || !response.ok) return;
        const body = (await response.json()) as { paymentStatus?: string; orderStatus?: string };
        const pending = body.paymentStatus === "pending" || body.orderStatus === "pending_payment" || !body.paymentStatus;
        setStatusPending(pending);
        if (!pending && body.paymentStatus) window.location.assign(`/c/${reference}`);
      } catch {
        /* A missed poll is not a declined payment. The next one tries again. */
      }
    };
    void look();
    const id = window.setInterval(() => void look(), 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [pollStatus, waiting]);

  async function checkStatus() {
    if (!waiting) return;
    try {
      const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(waiting.reference)}`);
      if (!response.ok) return;
      const body = (await response.json()) as { paymentStatus?: string; orderStatus?: string };
      const pending = body.paymentStatus === "pending" || body.orderStatus === "pending_payment" || !body.paymentStatus;
      setStatusPending(pending);
      if (!pending && body.paymentStatus) window.location.assign(`/c/${waiting.reference}`);
    } catch {
      setProblem(classifyPayProblem({ status: 0 }));
    }
  }

  const when = ghanaWhen(event.startsAt);
  const couponCode = hold?.couponCode ?? null;
  const blocked = problem?.kind === "blocked" ? problem.code : null;
  const screen = livePayScreen({
    waiting: Boolean(waiting),
    localStub: waiting?.mode === "local-stub",
    replayNotice,
    promptEnded: promptLeft <= 0,
    pending: statusPending,
    blocked,
    holdEnded: problem?.kind === "ended" || holdEnded,
    turnstile: problem?.kind === "turnstile",
    freeClaim: problem?.kind === "free" || Boolean(couponCode && hold && hold.buyerTotalPesewas === 0),
  });
  const payNetwork: PayNetwork = network === "telecel" || network === "at" ? network : "mtn";

  if (previewId) {
    const pending = previewId === "s05" || previewId === "s05c" || previewId === "s05g";
    const coupon = previewId === "s04c" || previewId === "s04d";
    if (pending) {
      return (
        <PendingFrame onClose={onClose}>
          <PreviewPay id={previewId} event={event} />
        </PendingFrame>
      );
    }
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title={coupon ? "Add a coupon" : "Pay for 1 ticket"}
        subtitle={coupon ? event.title : "No account needed"}
        lead={
          coupon ? undefined : (
            <button type="button" className="ck-iconbtn" aria-label="Back" onClick={onClose}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )
        }
        panelClassName={coupon ? "sc-checkout sc-checkout-fit" : "sc-checkout"}
        portaled
        openerRef={openerRef}
      >
        <PreviewPay id={previewId} event={event} />
      </BottomSheet>
    );
  }

  const qty = hold?.quantity ?? quantity;
  const showPay = Boolean((hold || waiting) && !editing);
  const ticketWord = qty === 1 ? "ticket" : "tickets";
  const couponSheet = Boolean(couponOpen || couponError);

  const payView = (hold || waiting) && !editing ? (
        <CheckoutPay
          screen={screen}
          eventTitle={event.title}
          whenLabel={when ? `${when.day}, ${when.time}` : ""}
          tierLabel={`${hold?.tierName ?? "Tickets"} × ${hold?.quantity ?? quantity}`}
          totalPesewas={hold?.buyerTotalPesewas ?? 0}
          lines={priceLines(hold?.quote, Boolean(couponCode))}
          couponCode={couponCode}
          couponError={couponError}
          holdMs={leftMs}
          canExtend={holdWarns(leftMs) && screen === "s04" && extendNote !== EXTEND_COPY.already_extended}
          extendNote={extendNote}
          name={name}
          phone={phone}
          email={email}
          onName={(value) => {
            setName(value);
            setFieldError((current) => ({ ...current, name: undefined }));
          }}
          onPhone={(value) => {
            setPhone(value);
            setFieldError((current) => ({ ...current, phone: undefined }));
          }}
          onEmail={(value) => {
            setEmail(value);
            setFieldError((current) => ({ ...current, email: undefined }));
          }}
          fieldError={fieldError}
          coupon={coupon}
          couponOpen={couponOpen || Boolean(couponError)}
          onCoupon={(value) => {
            setCoupon(value);
            setCouponError("");
          }}
          onToggleCoupon={() => {
            setCouponOpen((openCoupon) => !openCoupon);
            setCouponError("");
          }}
          onApplyCoupon={() => void applyCoupon()}
          method={channel}
          network={payNetwork}
          onMethod={setChannel}
          onNetwork={setNetwork}
          banner={problem?.kind === "banner" ? problem.message : null}
          bannerOffline={problem?.kind === "banner" && problem.message === PAY_COPY.networkDown}
          alert={problem?.kind === "alert" ? problem.message : null}
          onRetry={() => {
            if (lastPay.current) void submitPay(lastPay.current);
          }}
          onPay={sendPay}
          payBusy={payBusy}
          promptMs={promptLeft}
          promptNote={promptSaid}
          holdAlsoEnded={leftMs <= 0}
          onCheckStatus={() => void checkStatus()}
          onKeepWaiting={() => setReplayNotice(false)}
          onStartAgain={startAgain}
          onBack={onClose}
          onExtend={() => void extend()}
          onTurnstileRetry={() => {
            setProblem(null);
            setTurnstileNonce((value) => value + 1);
          }}
          turnstile={<Turnstile siteKey={siteKey} resetKey={turnstileNonce} />}
          onSimulate={() => void simulate()}
          simulateBusy={busy}
          blockedMessage={problem?.kind === "blocked" ? problem.message : ""}
          submit
        />
  ) : null;

  if (open && waiting && !editing) return <PendingFrame onClose={onClose}>{payView}</PendingFrame>;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (couponSheet) {
          setCouponOpen(false);
          setCouponError("");
          return;
        }
        onClose();
      }}
      title={
        couponSheet
          ? "Add a coupon"
          : showPay
            ? waiting
              ? "Payment"
              : `Pay for ${qty} ${ticketWord}`
            : free
              ? "Free ticket"
              : "Choose tickets"
      }
      subtitle={couponSheet ? event.title : showPay && !waiting ? "No account needed" : undefined}
      lead={
        showPay && !waiting && !couponSheet ? (
          <button
            type="button"
            className="ck-iconbtn"
            aria-label="Back"
            onClick={() => {
              if (couponSheet) {
                setCouponOpen(false);
                setCouponError("");
                return;
              }
              setEditing(true);
            }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : undefined
      }
      openerRef={openerRef}
      portaled
      panelClassName={showPay ? (couponSheet ? "sc-checkout sc-checkout-fit" : "sc-checkout") : undefined}
    >
      {error ? (
        <p id={errorId} className="note note-danger" role="alert">
          {error}
        </p>
      ) : null}
      <p className="visually-hidden" aria-live="polite">
        {announced}
      </p>
      {(!hold && !waiting) || editing ? (
        <form
          className="form-stack"
          onSubmit={(eventForm) => {
            if (hold && !free) {
              eventForm.preventDefault();
              setEditing(false);
              return;
            }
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
      {payView}
    </BottomSheet>
  );
}

function PendingFrame({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useLayoutEffect(() => {
    const heading = ref.current?.querySelector<HTMLElement>("#ck-wait-title");
    (heading ?? ref.current)?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <section ref={ref} className="ck-pending-page" tabIndex={-1} aria-label="Payment pending">
      {children}
    </section>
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
