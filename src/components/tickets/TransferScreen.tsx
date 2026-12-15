"use client";

import { useEffect, useState, useRef } from "react";

import { BackIcon, CloseIcon, HelpIcon, MailIcon, RefreshIcon, SendIcon, WifiOffIcon } from "@/components/ticket/icons";
import { claimCodeBody, claimIntro, sentBody, type TransferModel } from "@/lib/tickets/transfers";
import { cancelTransfer, confirmTransfer, verifyClaim } from "@/lib/tickets/transfer-actions";

function BanIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7 17 L17 7" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 12.2 10.2 5.5h8.3v8.3l-6.7 6.7a1.6 1.6 0 0 1-2.3 0l-6-6a1.6 1.6 0 0 1 0-2.3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="15.2" cy="8.8" r="1.15" fill="currentColor" />
    </svg>
  );
}

function TicketNoteIcon({ tone = "ink" }: { tone?: "ink" | "green" }) {
  return (
    <svg className={tone === "green" ? "xfer-ico-green" : undefined} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4.2 8.4A2.2 2.2 0 0 1 6.4 6.2h11.2a2.2 2.2 0 0 1 2.2 2.2v1.2a1.8 1.8 0 0 0 0 3.6v1.2a2.2 2.2 0 0 1-2.2 2.2H6.4a2.2 2.2 0 0 1-2.2-2.2v-1.2a1.8 1.8 0 0 0 0-3.6V8.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M12 8.2v7.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="1.5 2.1" strokeLinecap="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8 V12 L15 14" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg width="35" height="25" viewBox="0 0 35 25" aria-hidden="true">
      <path
        d="M3.2 1.3h28.6a2 2 0 0 1 2 2v2.2a6.8 6.8 0 0 0 0 13.6v2.2a2 2 0 0 1-2 2H3.2a2 2 0 0 1-2-2v-2.2a6.8 6.8 0 0 0 0-13.6V3.3a2 2 0 0 1 2-2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M17.5 5.6v13.8" fill="none" stroke="currentColor" strokeWidth="2.3" strokeDasharray="2.3 3" strokeLinecap="round" />
    </svg>
  );
}

function EventCard({ model }: { model: TransferModel }) {
  return (
    <article className="xfer-card">
      <span className="xfer-poster" aria-hidden="true" />
      <span>
        <strong>{model.title}</strong>
        <span>
          {model.tier} · {model.when}
        </span>
      </span>
    </article>
  );
}

function IconButton({ href, label, kind }: { href: string; label: string; kind: "close" | "back" }) {
  return (
    <a className="xfer-icon" href={href} aria-label={label}>
      {kind === "close" ? <CloseIcon /> : <BackIcon />}
    </a>
  );
}

function Primary({ href, label, disabled = false }: { href?: string; label: string; disabled?: boolean }) {
  if (disabled || !href) {
    return (
      <button type="button" className="xfer-btn" disabled>
        {label}
      </button>
    );
  }
  return (
    <a className="xfer-btn" href={href}>
      {label}
    </a>
  );
}

export function TransferScreen({ model, confirm = false }: { model: TransferModel; confirm?: boolean }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [digits, setDigits] = useState(() => model.shownCode.replace(/\s/g, "").slice(0, 6));
  const back = model.live ? model.listHref : "/preview/g1/t5";
  const offer = model.live ? `/tickets/${model.reference}/transfer` : "/preview/g1/t1";
  const sent = model.live ? `/tickets/${model.reference}/transfer/sent` : "/preview/g1/t3";
  const cancelled = model.live ? `/tickets/${model.reference}/transfer/cancelled` : "/preview/g1/t6";
  const claim = model.live ? `/claim/${model.reference}` : "/preview/g1/t4";
  const code = model.live ? `/claim/${model.reference}/code` : "/preview/g1/t4b";

  useEffect(() => {
    if (!confirm || !model.live) return;
    const root = dialogRef.current;
    if (!root) return;
    const focusable = () =>
      [...root.querySelectorAll<HTMLElement>("button, a[href], input")].filter((node) => !node.hasAttribute("disabled"));
    const items = focusable();
    items[items.length - 1]?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        window.location.assign(offer);
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = focusable();
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirm, model.live, offer]);

  const layout = model.frame === "used" ? "center" : model.frame === "returned" ? "return" : "split";
  const nav =
    model.frame === "claim"
      ? null
      : model.frame === "code" || model.frame === "used" || model.frame === "returned"
        ? { href: model.frame === "code" ? claim : back, kind: "back" as const, label: "Back" }
        : { href: back, kind: "close" as const, label: "Close" };
  const title =
    model.frame === "code" ? "Claim ticket" : model.frame === "used" ? "Claim a ticket" : model.frame === "returned" ? "Ticket" : "Transfer ticket";

  return (
    <main
      className={`xfer-page xfer-layout-${layout}${confirm && model.frame === "offer" ? " xfer-confirm" : ""}`}
      data-buyer-screen={model.frame}
      data-preview={model.live ? undefined : "true"}
    >
      <div className="xfer-wrap">
        {nav ? (
          <div className="xfer-top">
            <IconButton href={nav.href} label={nav.label} kind={nav.kind} />
            <h1>{title}</h1>
            <span className="xfer-icon-spacer" />
          </div>
        ) : null}
        <div className="xfer-grid">
          <div className="xfer-main">{model.frame === "code" ? <CodeStep model={model} digits={digits} onDigits={setDigits} /> : body(model, confirm)}</div>
          <div className="xfer-side">{actions(model, { sent, cancelled, code, digits }, confirm)}</div>
        </div>
      </div>
      {confirm && model.frame === "offer" ? (
        <div className="xfer-scrim">
          <div
            ref={dialogRef}
            className="xfer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="xfer-confirm-title"
          >
            <h2 id="xfer-confirm-title">Transfer to {model.contact}?</h2>
            <p>
              Your QR, backup code and any Wallet pass stop working right away. {model.friend} gets the ticket and a new QR. You can&apos;t undo this.
            </p>
            {model.live ? (
              <form className="xfer-form" action={confirmTransfer}>
                <input type="hidden" name="reference" value={model.reference} />
                <input type="hidden" name="contact" value={model.contact} />
                <button className="xfer-btn" type="submit">
                  Transfer ticket
                </button>
              </form>
            ) : (
              <Primary href={sent} label="Transfer ticket" />
            )}
            <a className="xfer-btn xfer-btn-quiet" href={offer}>
              Cancel
            </a>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function emphasizeContact(text: string, contact: string) {
  const at = contact ? text.indexOf(contact) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong>{contact}</strong>
      {text.slice(at + contact.length)}
    </>
  );
}

function body(model: TransferModel, confirm = false) {
  if (model.frame === "offer") {
    return (
      <>
        <EventCard model={model} />
        {confirm ? null : (
          <>
        <label className="xfer-label" htmlFor="xfer-contact">
          Friend&apos;s email or phone
        </label>
        <input
          id="xfer-contact"
          className="xfer-input"
          name="contact"
          form="xfer-offer"
          defaultValue={model.contact}
          readOnly={!model.live}
          autoComplete="off"
          inputMode="email"
        />
        <p className="xfer-help">We send the ticket there. They can claim it with or without an account.</p>
        <ul className="xfer-notes">
          <li>
            <BanIcon />
            <span>Your QR stops working the moment you transfer.</span>
          </li>
          <li>
            <TicketNoteIcon />
            <span>Your friend gets a new QR in their name.</span>
          </li>
          <li>
            <TagIcon />
            <span>Transfers are free. You can&apos;t add a price.</span>
          </li>
          <li>
            <ClockIcon />
            <span>
              Transfers close <strong>1 hour</strong> before the event starts.
            </span>
          </li>
        </ul>
        {model.error ? <p className="xfer-error">{model.error}</p> : null}
          </>
        )}
      </>
    );
  }
  if (model.frame === "sent") {
    return (
      <>
        <span className="xfer-mark" aria-hidden="true">
          <SendIcon size={36} />
        </span>
        <h2 className="xfer-headline">Ticket sent to {model.friend}.</h2>
        <p className="xfer-lead">{emphasizeContact(sentBody(model), model.contact)}</p>
        <EventCard model={model} />
        <ul className="xfer-notes">
          <li>
            <BanIcon />
            <span>Your QR for this ticket no longer works.</span>
          </li>
          <li>
            <MailIcon size={18} />
            <span>
              {model.live
                ? `Email is not connected, so nothing is sent when ${model.friend} claims it.`
                : `You'll get an email when ${model.friend} claims it.`}
            </span>
          </li>
          <li>
            <ClockIcon />
            <span>
              If {model.friend} hasn&apos;t claimed it by {model.cutoff} (1 hour before the event), it comes back to you.
            </span>
          </li>
        </ul>
        {model.live && model.claimPath ? <p className="xfer-link">Claim link, not sent: {model.claimPath}</p> : null}
      </>
    );
  }
  if (model.frame === "claim") {
    return (
      <>
        <p className="xfer-kicker">A TICKET FOR YOU</p>
        <h2 className="xfer-headline">{model.sender} sent you a ticket.</h2>
        <EventCard model={model} />
        <label className="xfer-label" htmlFor="xfer-name">
          Your name
        </label>
        <input id="xfer-name" className="xfer-input" name="holder" form="xfer-claim" defaultValue={model.holderName} readOnly={!model.live} />
        <p className="xfer-help">Shown on the ticket. The gate can find you by it.</p>
        <label className="xfer-label" htmlFor="xfer-claim-contact">
          Claim with
        </label>
        <input id="xfer-claim-contact" className="xfer-input" value={model.contact} readOnly />
        <p className="xfer-help">{claimIntro(model)}</p>
        <ul className="xfer-notes">
          <li>
            <TicketNoteIcon tone="green" />
            <span>Once claimed, the ticket and a new QR are yours. Claim by {model.cutoff}.</span>
          </li>
          <li>
            <WifiOffIcon size={18} />
            <span>Open it once online, then it works at the gate with no internet.</span>
          </li>
        </ul>
      </>
    );
  }
  if (model.frame === "used") {
    return (
      <div className="xfer-center">
        <div className="xfer-stub" aria-hidden="true">
          <TicketIcon />
        </div>
        <h2 className="xfer-headline">This claim link has been used</h2>
        <p className="xfer-lead">
          {model.friend}&apos;s ticket was already claimed, or the 7 days ran out. Ask {model.friend} to send it again.
        </p>
      </div>
    );
  }
  if (model.frame === "cancelled") {
    return (
      <>
        <span className="xfer-mark" aria-hidden="true">
          <RefreshIcon size={36} />
        </span>
        <h2 className="xfer-headline">Transfer cancelled</h2>
        <p className="xfer-lead">The ticket is back with you. {model.friend}&apos;s claim link no longer works.</p>
        <EventCard model={model} />
        <ul className="xfer-notes">
          <li>
            <RefreshIcon size={18} />
            <span>You have a new QR. Open the ticket once with signal so it works offline at the gate.</span>
          </li>
        </ul>
      </>
    );
  }
  return (
    <>
      <EventCard model={model} />
      <span className="xfer-badge">Back with you</span>
      <h2 className="xfer-headline">{model.friend} didn&apos;t claim it in time</h2>
      <p className="xfer-lead">
        Sending closed on {model.cutoff.replace(", ", " at ")}, 1 hour before the event, so the ticket came back to you with a new QR. It works on{" "}
        <span className="xfer-phone">this phone</span>
        <span className="xfer-device">this device</span> again.
      </p>
    </>
  );
}

function CodeStep({ model, digits, onDigits }: { model: TransferModel; digits: string; onDigits: (next: string) => void }) {
  const cells = digits.padEnd(6, " ").slice(0, 6).split("");
  return (
    <>
      <h2 className="xfer-headline">Check your email</h2>
      <p className="xfer-lead">{claimCodeBody(model)}</p>
      <div className="xfer-digits">
        {cells.map((digit, index) => (
          <input
            key={index}
            className={index === digits.length && digits.length < 6 ? "xfer-digit xfer-digit-on" : "xfer-digit"}
            name={`d${index}`}
            form="xfer-verify"
            inputMode="numeric"
            maxLength={1}
            aria-label={`Digit ${index + 1}`}
            value={digit.trim()}
            readOnly={!model.live}
            onChange={(event) => {
              const next = digits.split("");
              next[index] = event.target.value.replace(/\D/g, "").slice(-1);
              onDigits(next.join("").replace(/\s/g, "").slice(0, 6));
            }}
          />
        ))}
      </div>
      {model.testCodeLabel ? <p className="xfer-test-tag">{model.testCodeLabel}</p> : null}
      <div className="xfer-code-row">
        <span className="xfer-muted">{model.resendLabel}</span>
        <button type="button" className="xfer-textbtn">
          Send by WhatsApp
        </button>
      </div>
      <p className="xfer-help">Claim before the event starts. Transfers close 1 hour before.</p>
      {model.error ? <p className="xfer-error">{model.error}</p> : null}
    </>
  );
}

function actions(model: TransferModel, hrefs: { sent: string; cancelled: string; code: string; digits: string }, confirm = false) {
  if (model.frame === "offer") {
    if (confirm) return null;
    if (!model.live) return <Primary href="/preview/g1/t2" label="Continue" />;
    return (
      <form id="xfer-offer" className="xfer-form" method="get">
        <input type="hidden" name="confirm" value="1" />
        <button className="xfer-btn" type="submit">
          Continue
        </button>
      </form>
    );
  }
  if (model.frame === "sent") {
    return (
      <>
        <Primary href={model.listHref} label="Back to my tickets" />
        {model.live ? (
          <form className="xfer-form" action={cancelTransfer}>
            <input type="hidden" name="reference" value={model.reference} />
            <button className="xfer-btn xfer-btn-quiet" type="submit">
              Cancel transfer
            </button>
          </form>
        ) : (
          <a className="xfer-btn xfer-btn-quiet" href={hrefs.cancelled}>
            Cancel transfer
          </a>
        )}
      </>
    );
  }
  if (model.frame === "claim") {
    if (!model.live) return <Primary href={hrefs.code} label="Claim ticket" />;
    return (
      <form id="xfer-claim" className="xfer-form" action={verifyClaim}>
        <input type="hidden" name="token" value={model.reference} />
        <input type="hidden" name="step" value="start" />
        <button className="xfer-btn" type="submit">
          Claim ticket
        </button>
      </form>
    );
  }
  if (model.frame === "code") {
    const ready = hrefs.digits.replace(/\s/g, "").length >= 6;
    if (!model.live || !ready) return <Primary label="Claim ticket" disabled />;
    return (
      <form id="xfer-verify" className="xfer-form" action={verifyClaim}>
        <input type="hidden" name="token" value={model.reference} />
        <input type="hidden" name="holder" value={model.holderName} />
        <button className="xfer-btn" type="submit">
          Claim ticket
        </button>
      </form>
    );
  }
  if (model.frame === "used") {
    return (
      <>
        <Primary href={model.listHref} label="Open my tickets" />
        <a className="xfer-btn xfer-btn-quiet" href={model.findHref}>
          Find events
        </a>
      </>
    );
  }
  if (model.frame === "cancelled") return <Primary href={model.ticketHref} label="Open my ticket" />;
  return (
    <>
      <Primary href={model.ticketHref} label="Show my QR" />
      <p className="xfer-help-row">
        <HelpIcon /> Need help? <a href={model.helpHref}>Help centre</a>
      </p>
    </>
  );
}
