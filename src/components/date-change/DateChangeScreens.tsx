import type { ReactNode } from "react";

import { DateChangeShell } from "@/components/date-change/DateChangeChrome";

function ShieldIcon({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 2.8 4.6 6v5.6c0 4.7 3.1 8.1 7.4 9.5 4.3-1.4 7.4-4.8 7.4-9.5V6L12 2.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="m8.4 12.2 2.3 2.3 4.9-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M6.4 6.3a1.7 1.7 0 1 1 2.3 1.6c-.5.3-.8.7-.8 1.3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="8" cy="11.3" r="0.7" fill="currentColor" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true">
      <path d="M20.2 12A8.2 8.2 0 1 1 17.6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20.2 4.6V9.2h-4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.8 12A8.2 8.2 0 0 0 6.4 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.8 19.4V14.8h4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true">
      <path d="m5 12.5 4.4 4.4L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DateChangeProve({
  preview = false,
  signInHref = "/auth/sign-in",
  findHref = "/find",
  helpHref = "/help",
}: {
  preview?: boolean;
  signInHref?: string;
  findHref?: string;
  helpHref?: string;
}) {
  const actions = (
    <>
      <a className="dc-btn dc-btn-ink" href={signInHref}>
        Sign in
      </a>
      <a className="dc-btn dc-btn-secondary" href={findHref}>
        Find my tickets
      </a>
    </>
  );
  return (
    <DateChangeShell
      preview={preview}
      phoneUrl="myticket.gh/e/accra-sunset-sessions"
      deskUrl="myticket.gh/tickets"
      aside={<div className="dc-aside-card">{actions}</div>}
    >
      <div className="dc-prove">
        <div className="dc-hero-ico">
          <ShieldIcon />
        </div>
        <h1 className="dc-h-xl">Is this your ticket?</h1>
        <p className="dc-body">To keep or refund a ticket, sign in, or find your tickets with the email you used to buy them.</p>
        <p className="dc-note">
          <ShieldIcon size={18} />
          <span>Only the ticket holder can ask for a refund. The refund starts only when you press the button.</span>
        </p>
        <p className="dc-help">
          <HelpIcon />
          <span>
            Need help? <a href={helpHref}>Help centre</a>
          </span>
        </p>
        <div className="dc-phone-bar">{actions}</div>
      </div>
    </DateChangeShell>
  );
}

export function DateChangeChoiceView({
  preview = false,
  selected = "keep",
  onSelect,
  onConfirm,
  notice,
  ticketIds = [],
  title = "Accra Sunset Sessions",
  when = "General · now Sat 9 Jan 2027 · 4 PM",
}: {
  preview?: boolean;
  selected?: "keep" | "refund";
  onSelect?: (choice: "keep" | "refund") => void;
  onConfirm?: () => void;
  notice?: string;
  ticketIds?: string[];
  title?: string;
  when?: string;
}) {
  const confirmLabel = selected === "keep" ? "Confirm: keep my ticket" : "Confirm: get the ticket price back";
  const confirm = preview ? (
    <div className="dc-btn dc-btn-ink">{confirmLabel}</div>
  ) : (
    <button className="dc-btn dc-btn-ink" type="button" onClick={onConfirm}>
      {confirmLabel}
    </button>
  );
  return (
    <DateChangeShell
      preview={preview}
      phoneUrl="myticket.gh/t/k8Rz2QvX7m/date-change"
      deskUrl="myticket.gh/tickets/k8Rz2QvX7m/refund"
      aside={<div className="dc-aside-card">{confirm}</div>}
    >
      <div className="dc-choice">
        <span className="dc-badge">Date changed</span>
        <h1 className="dc-h-lg">Keep your ticket or get your money back?</h1>
        <div className="dc-event">
          <div className="dc-poster" aria-hidden="true" />
          <div>
            <div className="dc-event-title">{title}</div>
            <div className="dc-muted">{when}</div>
          </div>
        </div>
        {ticketIds.length > 0 ? (
          <ul className="dc-sr">
            {ticketIds.map((id) => (
              <li key={id} data-ticket-id={id}>
                Your ticket {id}
              </li>
            ))}
          </ul>
        ) : null}
        <ChoiceCard
          preview={preview}
          selected={selected === "keep"}
          title="Keep my ticket"
          body="Same QR and backup code. Works on Sat 9 Jan."
          onSelect={() => onSelect?.("keep")}
        />
        <ChoiceCard
          preview={preview}
          selected={selected === "refund"}
          title="Get the ticket price back"
          body="To MTN MoMo •• 0142. Mobile Money refunds go back within 14 working days to the wallet you paid with. Your ticket stops working."
          price="GH¢ 250.00"
          onSelect={() => onSelect?.("refund")}
        />
        <p className="dc-fine">
          Ask by <b>Mon 14 Dec</b> (14 days after the date change). Fees (GH¢ 21.80) are non-refundable.
        </p>
        {notice ? (
          <p className="dc-fine" role="status">
            {notice}
          </p>
        ) : null}
        <div className="dc-phone-bar">{confirm}</div>
      </div>
    </DateChangeShell>
  );
}

function ChoiceCard({
  preview,
  selected,
  title,
  body,
  price,
  onSelect,
}: {
  preview: boolean;
  selected: boolean;
  title: string;
  body: string;
  price?: string;
  onSelect: () => void;
}) {
  const inner = (
    <>
      <span className={selected ? "dc-radio dc-radio-on" : "dc-radio"} />
      <span className="dc-opt-copy">
        <span className="dc-opt-title">{title}</span>
        <span className="dc-muted dc-opt-body">{body}</span>
      </span>
      {price ? <span className="dc-price">{price}</span> : null}
    </>
  );
  if (preview) {
    return <div className={selected ? "dc-opt dc-opt-sel" : "dc-opt"}>{inner}</div>;
  }
  return (
    <button className={selected ? "dc-opt dc-opt-sel" : "dc-opt"} type="button" onClick={onSelect} aria-pressed={selected}>
      {inner}
    </button>
  );
}

export function DateChangeDone({
  preview = false,
  kind,
  primaryHref = "/",
  secondaryHref,
  onSecondary,
  extra,
}: {
  preview?: boolean;
  kind: "refund" | "keep";
  primaryHref?: string;
  secondaryHref?: string;
  onSecondary?: () => void;
  extra?: ReactNode;
}) {
  const refund = kind === "refund";
  return (
    <DateChangeShell
      preview={preview}
      phoneUrl="myticket.gh/t/k8Rz2QvX7m/date-change"
      deskUrl={refund ? "myticket.gh/tickets/k8Rz2QvX7m/refund" : "myticket.gh/tickets/k8Rz2QvX7m/date-change"}
    >
      <div className="dc-done">
        <div className="dc-hero-ico">{refund ? <RefreshIcon /> : <CheckIcon />}</div>
        <h1 className="dc-h-md">{refund ? "Refund on its way" : "You're all set for Sat 9 Jan"}</h1>
        <p className="dc-done-copy">
          {refund
            ? "We've approved your refund. It will go back to the Mobile Money wallet you paid with (MTN MoMo •• 0142), within 14 working days. Your ticket no longer works. Fees (GH¢ 21.80) are non-refundable."
            : "Your ticket, QR and backup code stay the same. We'll remind you on the day."}
        </p>
        {preview ? (
          <>
            <div className="dc-btn dc-btn-ink dc-btn-fit">{refund ? "Find other events" : "Open my ticket"}</div>
            <div className="dc-btn dc-btn-quiet dc-btn-fit">{refund ? "See receipt" : "Add new date to calendar"}</div>
          </>
        ) : (
          <>
            <a className="dc-btn dc-btn-ink dc-btn-fit" href={primaryHref}>
              {refund ? "Find other events" : "Open my ticket"}
            </a>
            {onSecondary ? (
              <button className="dc-btn dc-btn-quiet dc-btn-fit" type="button" onClick={onSecondary}>
                {refund ? "See receipt" : "Add new date to calendar"}
              </button>
            ) : (
              <a className="dc-btn dc-btn-quiet dc-btn-fit" href={secondaryHref ?? "/"}>
                {refund ? "See receipt" : "Add new date to calendar"}
              </a>
            )}
          </>
        )}
        {extra}
      </div>
    </DateChangeShell>
  );
}
