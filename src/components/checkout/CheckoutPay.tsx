"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";

import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { CodeField } from "@/components/ui/CodeField";
import { MoneyText } from "@/components/ui/MoneyText";
import { TextField } from "@/components/ui/TextControl";
import { checkoutMessage, couponAppliedLine, couponProblemLine, NO_MONEY_YET, PAY_COPY } from "@/lib/checkout/copy";
import {
  formatPrompt,
  promptNetwork,
  type PayNetwork,
  type PayScreen,
  type PriceLine,
} from "@/lib/checkout/pay-ui";
import { formatCedis } from "@/lib/fees/quote";

export type CheckoutPayProps = {
  screen: PayScreen;
  eventTitle: string;
  whenLabel: string;
  tierLabel: string;
  totalPesewas: number;
  lines: PriceLine[] | null;
  couponCode: string | null;
  couponError: string;
  couponEffect?: string | null;
  holdMs: number;
  canExtend: boolean;
  extendNote: string;
  name: string;
  phone: string;
  email: string;
  onName?: (value: string) => void;
  onPhone?: (value: string) => void;
  onEmail?: (value: string) => void;
  fieldError?: { name?: string; phone?: string; email?: string };
  coupon?: string;
  couponOpen?: boolean;
  onCoupon?: (value: string) => void;
  onToggleCoupon?: () => void;
  onApplyCoupon?: () => void;
  method?: "momo" | "card";
  network?: PayNetwork;
  onMethod?: (method: "momo" | "card") => void;
  onNetwork?: (network: PayNetwork) => void;
  banner?: string | null;
  bannerOffline?: boolean;
  alert?: string | null;
  onRetry?: () => void;
  onPay?: () => void;
  payBusy?: boolean;
  promptMs?: number;
  promptNote?: string;
  holdAlsoEnded?: boolean;
  onCheckStatus?: () => void;
  onKeepWaiting?: () => void;
  onStartAgain?: () => void;
  onBack?: () => void;
  onExtend?: () => void;
  onTurnstileRetry?: () => void;
  turnstile?: ReactNode;
  onSimulate?: () => void;
  simulateBusy?: boolean;
  blockedMessage?: string;
  submit?: boolean;
};

const NETWORKS: { id: PayNetwork; label: string; color: string }[] = [
  { id: "mtn", label: "MTN MoMo", color: "#FFCC00" },
  { id: "telecel", label: "Telecel Cash", color: "#E30613" },
  { id: "at", label: "AT Money", color: "#0057B8" },
];

function heldUntil(holdMs: number): string {
  const at = new Date(Date.now() + Math.max(0, holdMs));
  const clock = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(at);
  return `Your tickets are held until ${clock}. Need more time? You can add 5 minutes once.`;
}

function lineLabel(label: string): string {
  if (label === "Tickets") return "Ticket";
  if (label === "Booking fee") return "Booking fee (6% + GH¢ 1.50)";
  if (label === "Payment fee") return "Payment fee (1.95%)";
  return label;
}

function feePesewas(lines: PriceLine[] | null): number | null {
  if (!lines) return null;
  const fees = lines.filter((line) => line.label !== "Tickets");
  if (fees.length === 0) return null;
  return fees.reduce((sum, line) => sum + line.pesewas, 0);
}

function StrokeIcon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      className="ck-ico"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

function CardIcon() {
  return (
    <StrokeIcon size={20}>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </StrokeIcon>
  );
}

function TagIcon() {
  return (
    <StrokeIcon size={18}>
      <path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" />
      <circle cx="7.5" cy="7.5" r="1" />
    </StrokeIcon>
  );
}

function ChevronRight() {
  return (
    <StrokeIcon size={18}>
      <path d="m9 18 6-6-6-6" />
    </StrokeIcon>
  );
}

function ChevronDown() {
  return (
    <StrokeIcon size={14}>
      <path d="m6 9 6 6 6-6" />
    </StrokeIcon>
  );
}

function CheckIcon() {
  return (
    <StrokeIcon size={14}>
      <path d="M20 6 9 17l-5-5" />
    </StrokeIcon>
  );
}

function InfoMark() {
  return (
    <StrokeIcon size={14}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </StrokeIcon>
  );
}

function LockMark() {
  return (
    <StrokeIcon size={13}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </StrokeIcon>
  );
}

function AlertIcon() {
  return (
    <StrokeIcon size={14}>
      <path d="M12 8v5" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.8 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0z" />
    </StrokeIcon>
  );
}

function WaitSpinner() {
  return (
    <p className="ck-wait">
      <span className="sc-spin" aria-hidden="true" />
      <span className="ck-wait-still">{PAY_COPY.loading}</span>
    </p>
  );
}

function PromptSteps({ network, totalPesewas }: { network: PayNetwork; totalPesewas: number }) {
  const who = promptNetwork(network);
  return (
    <>
      <h3>No prompt?</h3>
      <ol className="ck-steps">
        <li>
          <span className="ck-step-n" aria-hidden="true">1</span>
          <span>
            {who.dial ? (
              <>
                Dial <strong>*170#</strong>, choose <strong>My Wallet</strong>, then <strong>My Approvals</strong>.
              </>
            ) : (
              PAY_COPY.otherNetwork
            )}
          </span>
        </li>
        <li>
          <span className="ck-step-n" aria-hidden="true">2</span>
          <span>
            Approve the <MoneyText pesewas={totalPesewas} /> payment to Paystack.
          </span>
        </li>
      </ol>
      <p className="ck-step-note">
        These steps are for {who.name}. {who.others} buyers see their own network&apos;s steps.
      </p>
      <p className="ck-keep">
        Keep this page open. We&apos;ll move on by ourselves once {who.short} confirms. Approve only one prompt.
      </p>
    </>
  );
}

function CouponView(props: CheckoutPayProps) {
  const applied = props.screen === "s04c" || (Boolean(props.couponCode) && !props.couponError);
  const code = props.couponCode || props.coupon || "";
  const problem = props.couponError ? couponProblemLine(code, props.couponError) : "";
  return (
    <div className="ck-coupon-view">
      <div className="sheet-scroll">
        <TextField
          id="pay-coupon"
          label={PAY_COPY.couponLabel}
          autoComplete="off"
          tone={applied ? "ok" : problem ? "bad" : undefined}
          describedBy={applied ? "pay-coupon-ok" : problem ? "pay-coupon-error" : undefined}
          value={props.coupon ?? props.couponCode ?? ""}
          onChange={(event) => props.onCoupon?.(event.target.value)}
        />
        {applied ? (
          <p id="pay-coupon-ok" className="ck-ok" role="status">
            <CheckIcon />
            {couponAppliedLine(props.couponCode ?? "", props.couponEffect)}
          </p>
        ) : null}
        {problem ? (
          <p id="pay-coupon-error" className="ck-bad" role="alert">
            <AlertIcon />
            {problem}
          </p>
        ) : null}
        {problem ? null : (
        <div className="ck-total ck-sum sc-pay-lines">
          {props.lines?.map((line) => (
            <p key={line.label}>
              <span>{line.label}</span>
              <MoneyText pesewas={line.pesewas} />
            </p>
          ))}
          <p className="ck-sum-total">
            <span>Total</span>
            <MoneyText pesewas={props.totalPesewas} />
          </p>
        </div>
        )}
      </div>
      <div className="sheet-action">
        {applied ? (
          <Button type="button" className="ck-pay-btn" onClick={props.onToggleCoupon}>
            {PAY_COPY.useCoupon}
          </Button>
        ) : problem ? (
          <>
            <Button type="button" className="ck-pay-btn" onClick={() => props.onCoupon?.("")}>
              {PAY_COPY.tryAnother}
            </Button>
            <Button type="button" variant="quiet" onClick={props.onToggleCoupon}>
              {PAY_COPY.payWithout}
            </Button>
          </>
        ) : (
          <>
            <Button type="button" className="ck-pay-btn" onClick={props.onApplyCoupon} disabled={!props.coupon?.trim()}>
              {PAY_COPY.couponApply}
            </Button>
            <Button type="button" variant="quiet" onClick={props.onToggleCoupon}>
              {PAY_COPY.payWithout}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Details(props: CheckoutPayProps) {
  // Controlled by CheckoutFlow when handlers are passed; otherwise keep the choice locally so the
  // network pickers and card option always respond (design previews render without handlers).
  const [localMethod, setLocalMethod] = useState<"momo" | "card">(props.method ?? "momo");
  const [localNetwork, setLocalNetwork] = useState<PayNetwork>(props.network ?? "mtn");
  useEffect(() => {
    if (props.method) setLocalMethod(props.method);
  }, [props.method]);
  useEffect(() => {
    if (props.network) setLocalNetwork(props.network);
  }, [props.network]);
  const method = props.onMethod ? (props.method ?? "momo") : localMethod;
  const network = props.onNetwork ? (props.network ?? "mtn") : localNetwork;
  const chooseMethod = (next: "momo" | "card") => {
    setLocalMethod(next);
    props.onMethod?.(next);
  };
  const chooseNetwork = (next: PayNetwork) => {
    setLocalNetwork(next);
    setLocalMethod("momo");
    props.onMethod?.("momo");
    props.onNetwork?.(next);
  };
  const fieldError = props.fieldError ?? {};
  const freeDesign = props.screen === "m4z";
  const covered = props.screen === "free";
  const [breakdown, setBreakdown] = useState(true);
  const [holdTalk, setHoldTalk] = useState(true);
  const netsId = useId();
  const busyLabel = method === "card" ? PAY_COPY.opening : PAY_COPY.sending;
  const fees = feePesewas(props.lines);
  const payLabel = method === "card" ? `Pay ${formatCedis(props.totalPesewas)} by card` : `Pay ${formatCedis(props.totalPesewas)} with MoMo`;
  const couponSheet = props.screen === "s04c" || props.screen === "s04d" || Boolean(props.couponOpen);
  const holdTalkOpen = props.canExtend && holdTalk;
  const ended = props.screen === "tw2";
  const blocked = props.screen === "s04h" || props.screen === "s04x" || props.screen === "s04-debt";
  const overlay = holdTalkOpen || ended || blocked;

  if (couponSheet) return <CouponView {...props} />;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (covered || !props.submit) return;
    props.onPay?.();
  }

  return (
    <form className="ck-pay-form" onSubmit={submit}>
      <div className="ck-pay-main" aria-hidden={overlay ? true : undefined}>
        <div className="sheet-scroll">
          {props.alert ? (
            <p className="sc-field-error" role="alert">
              {props.alert}
            </p>
          ) : null}
          {props.banner ? (
            <div className="ck-banner">
              <Banner kind={props.bannerOffline ? "offline" : "warning"}>{props.banner}</Banner>
              <Button type="button" variant="secondary" onClick={props.onRetry}>
                {PAY_COPY.tryAgain}
              </Button>
            </div>
          ) : null}
          {props.extendNote ? <p role="status">{props.extendNote}</p> : null}
          {freeDesign ? null : (
            <>
              <TextField
                id="pay-name"
                label="Name on ticket"
                autoComplete="name"
                maxLength={60}
                required={props.submit}
                value={props.name}
                error={fieldError.name}
                onChange={(event) => props.onName?.(event.target.value)}
              />
              <TextField
                id="pay-email"
                label="Email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required={props.submit}
                value={props.email}
                error={fieldError.email}
                onChange={(event) => props.onEmail?.(event.target.value)}
              />
              <div className="sc-field ck-phone" data-invalid={fieldError.phone ? "true" : "false"}>
                <label className="sc-field-label" htmlFor="pay-phone">
                  Phone
                </label>
                <div className="ck-input">
                  <span className="ck-pre">+233</span>
                  <input
                    id="pay-phone"
                    autoComplete="tel"
                    inputMode="tel"
                    required={props.submit}
                    value={props.phone}
                    aria-invalid={fieldError.phone ? true : undefined}
                    aria-describedby={fieldError.phone ? "pay-phone-error" : "pay-phone-help"}
                    onChange={(event) => props.onPhone?.(event.target.value)}
                  />
                </div>
                <p id="pay-phone-help" className="ck-help">
                  {PAY_COPY.ticketHelp}
                </p>
                {fieldError.phone ? (
                  <p id="pay-phone-error" className="sc-field-error" role="alert">
                    {fieldError.phone}
                  </p>
                ) : null}
              </div>
            </>
          )}
          {freeDesign || covered ? null : (
            <>
              <h3 id={netsId} className="ck-sec">
                {PAY_COPY.payWithMomoHead}
              </h3>
              <div
                className="ck-nets"
                role="radiogroup"
                aria-labelledby={netsId}
                onKeyDown={(event) => {
                  const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
                  if (!keys.includes(event.key)) return;
                  event.preventDefault();
                  const current = method === "momo" ? NETWORKS.findIndex((item) => item.id === network) : -1;
                  const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
                  const nextIndex = (Math.max(current, 0) + step + NETWORKS.length) % NETWORKS.length;
                  const nextItem = NETWORKS[nextIndex];
                  if (!nextItem) return;
                  chooseNetwork(nextItem.id);
                  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button.ck-net");
                  buttons[nextIndex]?.focus();
                }}
              >
                {NETWORKS.map((item) => {
                  const selected = method === "momo" && network === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      className="ck-net"
                      aria-checked={selected}
                      data-selected={selected ? "true" : "false"}
                      tabIndex={selected || (method !== "momo" && item.id === "mtn") ? 0 : -1}
                      onClick={() => {
                        chooseNetwork(item.id);
                      }}
                    >
                      <span className="ck-swatch" style={{ background: item.color }} aria-hidden="true">
                        {selected ? (
                          <svg className="ck-net-check" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                            <path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : null}
                      </span>
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="ck-net-picked" aria-live="polite">
                {method === "card"
                  ? "Paying by card."
                  : `Paying with ${NETWORKS.find((item) => item.id === network)?.label ?? "MTN MoMo"}.`}
              </p>
              <div className="ck-momo">
                <span className="ck-pre">MoMo</span>
                <span className="ck-momo-num">{props.phone || "Your phone number"}</span>
                <button type="button" className="ck-same" onClick={() => document.getElementById("pay-phone")?.focus()}>
                  {PAY_COPY.sameAsPhone}
                </button>
              </div>
              <button
                type="button"
                className="ck-choice"
                aria-pressed={method === "card"}
                onClick={() => chooseMethod("card")}
              >
                <CardIcon />
                <span className="ck-choice-copy">
                  <span className="ck-choice-title">{PAY_COPY.payByCardTitle}</span>
                  <span className="ck-help">{PAY_COPY.cardHelp}</span>
                </span>
                <ChevronRight />
              </button>
              <button type="button" className="ck-choice ck-coupon" onClick={props.onToggleCoupon}>
                <TagIcon />
                <span className="ck-choice-copy">
                  <span className="ck-choice-title">{PAY_COPY.couponAsk}</span>
                </span>
                <span className="ck-add">Add</span>
              </button>
              {props.turnstile}
            </>
          )}
          {covered ? <p role="status">{checkoutMessage("use_free_claim")}</p> : null}
          <div className="ck-total sc-pay-lines">
            {props.couponCode ? (
              <p>
                Code <strong>{props.couponCode}</strong>
              </p>
            ) : null}
            <div className="ck-total-row">
              <span>{props.couponCode ? PAY_COPY.totalAfterCode : PAY_COPY.totalAllIn}</span>
              <span className="ck-total-amt">
                <MoneyText pesewas={props.totalPesewas} />
              </span>
            </div>
            {props.lines && !props.couponCode ? (
              <>
                <button type="button" className="ck-include" aria-expanded={breakdown} onClick={() => setBreakdown((open) => !open)}>
                  {PAY_COPY.whatsIncluded}
                  <ChevronDown />
                </button>
                {breakdown ? (
                  <div className="ck-break">
                    <div className="ck-rule" aria-hidden="true" />
                    {props.lines.map((line) => (
                      <p key={line.label}>
                        <span>{lineLabel(line.label)}</span>
                        <MoneyText pesewas={line.pesewas} />
                      </p>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
            <p className="ck-help ck-fees">
              <InfoMark />
              <span>{PAY_COPY.feesNote}</span>
            </p>
            <p className="ck-help">{NO_MONEY_YET}</p>
          </div>
          {props.couponCode && !covered ? (
            <Button type="button" variant="quiet" onClick={props.onStartAgain}>
              {PAY_COPY.startAgain}
            </Button>
          ) : null}
        </div>
        <div className="sheet-action">
          {covered ? (
            <Button type="button" variant="quiet" onClick={props.onStartAgain}>
              {PAY_COPY.startAgain}
            </Button>
          ) : freeDesign ? (
            <Button type="button">{PAY_COPY.getFree}</Button>
          ) : (
            <>
              {fees != null ? (
                <p className="ck-fee-line">
                  Includes <MoneyText pesewas={fees} /> fees · fees are non-refundable
                </p>
              ) : null}
              <Button
                type={props.submit ? "submit" : "button"}
                className="ck-pay-btn"
                busy={props.payBusy}
                onClick={props.submit ? undefined : props.onPay}
              >
                {props.payBusy ? busyLabel : payLabel}
              </Button>
              <p className="ck-secure">
                <LockMark />
                <span>{PAY_COPY.secured}</span>
              </p>
            </>
          )}
        </div>
      </div>
      {holdTalkOpen ? (
        <div className="ck-overlay">
          <div className="ck-dialog" role="alertdialog" aria-labelledby="ck-hold-title">
            <h3 id="ck-hold-title">{PAY_COPY.holdLeftTitle}</h3>
            <p>{heldUntil(props.holdMs)}</p>
            <Button type="button" className="ck-pay-btn" onClick={props.onExtend}>
              {PAY_COPY.addFive}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setHoldTalk(false)}>
              {PAY_COPY.keepGoing}
            </Button>
          </div>
        </div>
      ) : null}
      {ended ? (
        <div className="ck-overlay">
          <div className="ck-dialog" role="alertdialog" aria-labelledby="ck-ended-title">
            <div role="status">
              <h3 id="ck-ended-title">{PAY_COPY.holdEndedTitle}</h3>
              <p>{PAY_COPY.holdEndedBody}</p>
            </div>
            <Button type="button" className="ck-pay-btn" onClick={props.onStartAgain}>
              {PAY_COPY.startAgain}
            </Button>
            <Button type="button" variant="quiet" onClick={props.onBack}>
              {PAY_COPY.backToEvent}
            </Button>
          </div>
        </div>
      ) : null}
      {blocked ? (
        <div className="ck-overlay ck-block-overlay">
          <div className="ck-dialog ck-block" role="alertdialog" aria-labelledby="ck-block-title">
            <h3 id="ck-block-title">{props.screen === "s04h" ? PAY_COPY.salesHeldTitle : "New sales are paused"}</h3>
            <p role="status">{props.screen === "s04h" ? PAY_COPY.salesHeldBody : props.blockedMessage}</p>
            <Button type="button" className="ck-pay-btn" onClick={props.onBack}>
              {PAY_COPY.backToEvent}
            </Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}

function Notice({ message, action }: { message: string; action: ReactNode }) {
  return (
    <div className="ck-notice">
      <p role="status">{message}</p>
      {action}
    </div>
  );
}

export function CheckoutPay(props: CheckoutPayProps) {
  const [otp, setOtp] = useState("");
  const network = props.network ?? "mtn";
  const screen = props.screen;
  let body: ReactNode;
  switch (screen) {
    case "s04":
    case "s04c":
    case "s04d":
    case "tw1":
    case "tw1-nomore":
    case "tw2":
    case "s04x":
    case "s04h":
    case "s04-debt":
    case "nw2":
    case "m4z":
    case "free":
      body = <Details {...props} />;
      break;
    case "n07":
      body = (
        <Notice
          message={checkoutMessage("turnstile")}
          action={
            <Button type="button" onClick={props.onTurnstileRetry}>
              {PAY_COPY.tryAgain}
            </Button>
          }
        />
      );
      break;
    case "s05":
      body = (
        <div className="ck-pending">
          <div className="ck-pending-main">
            <div className="ck-pending-mark" aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="2" width="14" height="20" rx="2" />
                <path d="M12 18h.01" />
              </svg>
            </div>
            <h2 id="ck-wait-title" tabIndex={-1}>
              {PAY_COPY.checkPhone}
            </h2>
            <p className="sc-sr" aria-live="polite">
              {props.promptNote ?? ""}
            </p>
            <p className="ck-pending-lead">
              {promptNetwork(network).short} sent a prompt to <strong>{props.phone || "your phone"}</strong>. Enter your MoMo PIN to
              approve <MoneyText pesewas={props.totalPesewas} />.
            </p>
            <div className="ck-ring-row">
              <svg className="ck-ring" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
                <circle cx="26" cy="26" r="21" fill="none" stroke="var(--hm-line)" strokeWidth="6" />
                <circle
                  cx="26"
                  cy="26"
                  r="21"
                  fill="none"
                  stroke="var(--hm-text)"
                  strokeWidth="6"
                  strokeDasharray="132"
                  strokeDashoffset="37"
                  strokeLinecap="round"
                  transform="rotate(-90 26 26)"
                />
              </svg>
              <div>
                <p className="ck-wait-title">Waiting for approval</p>
                <p className="sc-count" aria-label={`${formatPrompt(props.promptMs ?? 0)} left to approve`}>
                  {formatPrompt(props.promptMs ?? 0)} left before the prompt expires
                </p>
              </div>
            </div>
            <PromptSteps network={network} totalPesewas={props.totalPesewas} />
          </div>
          <div className="ck-pending-actions">
            <Button type="button" variant="quiet" onClick={props.onRetry}>
              Resend prompt
            </Button>
            <button type="button" className="ck-other-way" onClick={() => props.onMethod?.("card")}>
              {PAY_COPY.otherWay}
            </button>
          </div>
        </div>
      );
      break;
    case "s05c":
      body = (
        <div className="ck-wait-block">
          <p role="status">{PAY_COPY.stillHeard}</p>
          {props.holdAlsoEnded ? <p>{PAY_COPY.holdAlsoEnded}</p> : null}
          <Button type="button" onClick={props.onCheckStatus}>
            {PAY_COPY.checkStatus}
          </Button>
          <p>{PAY_COPY.keepOpen}</p>
          <WaitSpinner />
        </div>
      );
      break;
    case "s05g":
      body = (
        <Notice
          message={PAY_COPY.promptOpen}
          action={
            <Button type="button" onClick={props.onKeepWaiting}>
              {PAY_COPY.keepWaiting}
            </Button>
          }
        />
      );
      break;
    case "s05b":
      body = (
        <div className="ck-notice">
          <p role="status">{PAY_COPY.declined}</p>
          <Button type="button" onClick={props.onRetry}>
            {PAY_COPY.tryAgain}
          </Button>
          <Button type="button" variant="secondary" onClick={() => props.onMethod?.("card")}>
            {PAY_COPY.payByCard}
          </Button>
        </div>
      );
      break;
    case "s05-timeout":
      body = (
        <Notice
          message={PAY_COPY.timedOut}
          action={
            <Button type="button" onClick={props.onRetry}>
              {PAY_COPY.sendPrompt}
            </Button>
          }
        />
      );
      break;
    case "s05-offline":
      body = <Notice message={PAY_COPY.offlinePrompt} action={null} />;
      break;
    case "s05-otp":
      body = (
        <div className="ck-notice">
          <CodeField
            length={6}
            label={PAY_COPY.otpLabel}
            hint={`${PAY_COPY.otpHelp} 6 digits.`}
            value={otp}
            onChange={setOtp}
          />
        </div>
      );
      break;
    case "s05-other":
      body = (
        <Notice
          message={PAY_COPY.otherWay}
          action={
            <Button type="button" variant="secondary" onClick={() => props.onMethod?.("card")}>
              {PAY_COPY.payByCard}
            </Button>
          }
        />
      );
      break;
    case "n10":
      body = (
        <div className="ck-notice">
          <p role="status">{PAY_COPY.cardFailed}</p>
          <Button type="button" onClick={props.onRetry}>
            {PAY_COPY.tryAgain}
          </Button>
          <Button type="button" variant="secondary" onClick={() => props.onMethod?.("momo")}>
            {PAY_COPY.payWithMomo}
          </Button>
        </div>
      );
      break;
    case "wo1":
      body = (
        <div className="ck-notice">
          <p role="status">{PAY_COPY.waitlist}</p>
          <p className="sc-count">{formatPrompt(props.promptMs ?? 3_600_000)}</p>
          <Button type="button">{`Pay ${formatCedis(props.totalPesewas)}`}</Button>
        </div>
      );
      break;
    case "wo2":
      body = <Notice message={PAY_COPY.waitlistEnded} action={null} />;
      break;
    case "stub":
      body = (
        <div className="ck-notice">
          <p className="note note-warn">{PAY_COPY.stubNote}</p>
          <Button type="button" busy={props.simulateBusy} onClick={props.onSimulate}>
            {PAY_COPY.stubButton}
          </Button>
        </div>
      );
      break;
    default: {
      const unreachable: never = screen;
      body = unreachable;
    }
  }
  return (
    <div data-checkout={screen} className="ck-pay">
      {body}
    </div>
  );
}
