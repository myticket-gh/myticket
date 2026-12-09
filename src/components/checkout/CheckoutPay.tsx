"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { CodeField } from "@/components/ui/CodeField";
import { PayMethod, type MomoNetwork } from "@/components/ui/PayMethod";
import { HoldTimer } from "@/components/ui/HoldTimer";
import { MoneyText } from "@/components/ui/MoneyText";
import { SummaryCard } from "@/components/ui/SummaryCard";
import { TextField } from "@/components/ui/TextControl";
import { checkoutMessage, NO_MONEY_YET, PAY_COPY, REFUND_RULE } from "@/lib/checkout/copy";
import { PHONE_HINT } from "@/lib/checkout/phone";
import {
  formatPrompt,
  momoSteps,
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

function networkLabel(network: PayNetwork): MomoNetwork {
  switch (network) {
    case "mtn":
      return "MTN";
    case "telecel":
      return "Telecel";
    case "at":
      return "AT Money";
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

function networkCode(label: MomoNetwork): PayNetwork {
  switch (label) {
    case "MTN":
      return "mtn";
    case "Telecel":
      return "telecel";
    case "AT Money":
      return "at";
    default: {
      const unreachable: never = label;
      return unreachable;
    }
  }
}

function PriceBlock({
  lines,
  totalPesewas,
  couponCode,
}: {
  lines: PriceLine[] | null;
  totalPesewas: number;
  couponCode: string | null;
}) {
  if (couponCode) {
    return (
      <div className="ck-lines">
        <p>
          Code <strong>{couponCode}</strong>
        </p>
        <p>
          {PAY_COPY.totalAfterCode} <MoneyText pesewas={totalPesewas} />
        </p>
      </div>
    );
  }
  return (
    <div className="ck-lines">
      {lines?.map((line) => (
        <p key={line.label}>
          <span>{line.label}</span> <MoneyText pesewas={line.pesewas} />
        </p>
      ))}
      <p>
        Total <MoneyText pesewas={totalPesewas} />
      </p>
    </div>
  );
}

function summaryLines(props: CheckoutPayProps): { label: string; value: string }[] {
  const date = { label: "Date", value: props.whenLabel };
  const tier = { label: props.tierLabel, value: "" };
  if (props.couponCode) return [date, tier, { label: "Code", value: props.couponCode }];
  const money = (props.lines ?? []).map((line) => ({ label: line.label, value: formatCedis(line.pesewas) }));
  return [date, tier, ...money];
}

function WaitSpinner() {
  return (
    <p className="ck-wait">
      <span className="sc-spin" aria-hidden="true" />
      <span className="ck-wait-still">{PAY_COPY.loading}</span>
    </p>
  );
}

function PromptSteps({ network }: { network: PayNetwork }) {
  const steps = momoSteps(network);
  if (!steps.known) return <p>{steps.lines[0]}</p>;
  return (
    <>
      <p>{PAY_COPY.momoApprove}</p>
      <ol className="ck-steps">
        {steps.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </>
  );
}

function Details(props: CheckoutPayProps) {
  const method = props.method ?? "momo";
  const network = props.network ?? "mtn";
  const fieldError = props.fieldError ?? {};
  const freeDesign = props.screen === "m4z";
  const covered = props.screen === "free";
  const busyLabel = method === "card" ? PAY_COPY.opening : PAY_COPY.sending;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (covered || !props.submit) return;
    props.onPay?.();
  }
  return (
    <form className="form-stack sc-pay-form" onSubmit={submit}>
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
        <div className="sc-pay-inline">
          <p className="ck-event">{props.eventTitle}</p>
          {props.whenLabel ? <p>{props.whenLabel}</p> : null}
          <p>{props.tierLabel}</p>
        </div>
        <HoldTimer remainingMs={props.holdMs} offerMoreTime={props.canExtend} onOfferMoreTime={props.onExtend} />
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
              id="pay-phone"
              label="Phone"
              autoComplete="tel"
              inputMode="tel"
              required={props.submit}
              value={props.phone}
              hint={PHONE_HINT}
              error={fieldError.phone}
              onChange={(event) => props.onPhone?.(event.target.value)}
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
          </>
        )}
        <div className="sc-pay-lines">
          <PriceBlock lines={props.lines} totalPesewas={props.totalPesewas} couponCode={props.couponCode} />
        </div>
        <p>{NO_MONEY_YET}</p>
        <p>{REFUND_RULE}</p>
        {covered ? <p role="status">{checkoutMessage("use_free_claim")}</p> : null}
        {props.couponCode || covered ? null : (
          <div className="ck-coupon">
            <Button type="button" variant="quiet" onClick={props.onToggleCoupon}>
              {PAY_COPY.couponAsk}
            </Button>
            {props.couponOpen ? (
              <>
                <TextField
                  id="pay-coupon"
                  label={PAY_COPY.couponLabel}
                  autoComplete="off"
                  value={props.coupon ?? ""}
                  error={props.couponError}
                  onChange={(event) => props.onCoupon?.(event.target.value)}
                />
                <Button type="button" variant="secondary" onClick={props.onApplyCoupon} disabled={!props.coupon?.trim()}>
                  {PAY_COPY.couponApply}
                </Button>
              </>
            ) : null}
          </div>
        )}
        {freeDesign || covered ? null : (
          <>
            <PayMethod
              method={method}
              network={networkLabel(network)}
              onMethod={(next) => props.onMethod?.(next)}
              onNetwork={(next) => props.onNetwork?.(networkCode(next))}
            />
            {method === "card" ? <p>{PAY_COPY.cardHelp}</p> : null}
            {props.turnstile}
            {props.couponCode ? (
              <Button type="button" variant="quiet" onClick={props.onStartAgain}>
                {PAY_COPY.startAgain}
              </Button>
            ) : null}
          </>
        )}
      </div>
      <div className="sc-pay-side">
        <SummaryCard
          className="sc-pay-summary"
          title={props.eventTitle}
          lines={summaryLines(props)}
          totalPesewas={props.totalPesewas}
          totalLabel={props.couponCode ? PAY_COPY.totalAfterCode : "Total"}
        />
        <div className="sheet-action">
          {covered ? (
            <Button type="button" variant="quiet" onClick={props.onStartAgain}>
              {PAY_COPY.startAgain}
            </Button>
          ) : freeDesign ? (
            <Button type="button">{PAY_COPY.getFree}</Button>
          ) : (
            <Button type={props.submit ? "submit" : "button"} busy={props.payBusy} onClick={props.submit ? undefined : props.onPay}>
              {props.payBusy ? busyLabel : `Pay ${formatCedis(props.totalPesewas)}`}
            </Button>
          )}
        </div>
      </div>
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
    case "nw2":
    case "m4z":
    case "free":
      body = <Details {...props} />;
      break;
    case "tw2":
      body = (
        <Notice
          message={PAY_COPY.holdEnded}
          action={
            <Button type="button" onClick={props.onStartAgain}>
              {PAY_COPY.startAgain}
            </Button>
          }
        />
      );
      break;
    case "s04x":
    case "s04h":
    case "s04-debt":
      body = (
        <Notice
          message={`${props.blockedMessage ?? ""} ${PAY_COPY.notCharged}`.trim()}
          action={
            <Button type="button" variant="secondary" onClick={props.onBack}>
              {PAY_COPY.backToEvent}
            </Button>
          }
        />
      );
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
        <div className="ck-wait-block">
          <p className="sc-count" aria-label={`${formatPrompt(props.promptMs ?? 0)} left to approve`}>
            {formatPrompt(props.promptMs ?? 0)}
          </p>
          <p className="sc-sr" aria-live="polite">
            {props.promptNote ?? ""}
          </p>
          <PromptSteps network={network} />
          <p>{PAY_COPY.keepOpen}</p>
          <WaitSpinner />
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
