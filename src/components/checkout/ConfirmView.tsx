import { MoneyText } from "@/components/ui/MoneyText";
import { ChatIcon, CheckIcon, HelpIcon, MailIcon, ReceiptIcon, WalletIcon, WifiOffIcon } from "@/components/ticket/icons";
import { givenName, ticketCountLabel } from "@/lib/tickets/pass-ui";

export type ConfirmKind = "paid" | "free" | "late_paid" | "late_refund" | "duplicate";

export type ConfirmModel = {
  kind: ConfirmKind;
  buyerName?: string;
  title?: string;
  tierName?: string;
  whenShort?: string;
  venue?: string;
  count?: number;
  totalPesewas?: number;
  ticketPesewas?: number;
  feePesewas?: number;
  network?: string;
  email?: string;
  whatsapp?: string;
  slug?: string;
  lead?: string;
  sentLine?: string;
  ticketHref: string;
  wallet?: { label: string; href?: string } | null;
  saved?: boolean;
};

function paidLine(model: ConfirmModel): string | null {
  if (typeof model.totalPesewas !== "number" || model.totalPesewas <= 0) return null;
  const network = model.network ? ` with ${model.network}` : "";
  return network;
}

export function ConfirmView({ model }: { model: ConfirmModel }) {
  const name = givenName(model.buyerName);
  const late = model.kind === "late_paid";
  const refund = model.kind === "late_refund" || model.kind === "duplicate";
  const free = model.kind === "free";
  const heading = refund
    ? model.kind === "duplicate"
      ? "Second charge"
      : "Payment came too late"
    : free || !name
      ? "You're in"
      : `You're in, ${name}.`;
  const cardTitle = late || refund ? model.title : model.tierName || model.title;
  const cardMeta = late
    ? [model.tierName, model.whenShort].filter(Boolean).join(" · ")
    : [model.whenShort, model.venue].filter(Boolean).join(" · ");
  const networkTail = paidLine(model);

  return (
    <div className={refund ? "cf-layout cf-refund" : late ? "cf-layout cf-late" : "cf-layout"}>
      <div className="cf-exit">
        <a className="cf-exit-btn" href={model.slug ? `/e/${model.slug}` : "/events"} aria-label="Back">
          ←
        </a>
        <a className="cf-exit-btn" href="/events" aria-label="Close">
          ×
        </a>
      </div>
      <div className="cf-main">
        <div className={refund ? "cf-mark cf-mark-sand" : "cf-mark"} aria-hidden="true">
          {refund ? <ReceiptIcon /> : <CheckIcon size={late ? 40 : 46} />}
        </div>
        <h1 className="cf-title">{heading}</h1>
        {model.kind === "late_paid" ? (
          <p className="cf-lead">
            Your MoMo approval came through after your hold ended. There were still tickets, so this one is yours.
          </p>
        ) : null}
        {model.kind === "late_refund" ? (
          <p className="cf-lead">
            {model.lead ??
              "Your MoMo approval came through after your hold ended, and the last tickets had sold out. No ticket was issued."}
          </p>
        ) : null}
        {model.kind === "duplicate" ? (
          <p className="cf-lead">
            This was a second charge for a ticket you already have. We&apos;re refunding the full amount, including fees, within 14 working days.
          </p>
        ) : null}
        {model.kind === "paid" || free ? (
          <p className="cf-lead">
            {typeof model.count === "number" ? `${ticketCountLabel(model.count)} for ` : "Your ticket for "}
            {model.title || "this event"}.{free ? null : typeof model.totalPesewas === "number" && model.totalPesewas > 0 ? (
              <>
                {" "}
                Paid <MoneyText pesewas={model.totalPesewas} />
                {networkTail}.
              </>
            ) : null}
          </p>
        ) : null}
        {free ? <p className="cf-free">Free ticket</p> : null}
        {!refund && cardTitle ? (
          <div className="cf-card">
            <div className="cf-thumb" aria-hidden="true">
              <span className="cf-thumb-a" />
              <span className="cf-thumb-b" />
            </div>
            <div className="cf-card-copy">
              <p className="cf-card-title">{cardTitle}</p>
              {cardMeta ? <p className="cf-card-meta">{cardMeta}</p> : null}
            </div>
          </div>
        ) : null}
        {model.kind === "paid" && model.saved !== false ? (
          <ul className="cf-notes">
            <li>
              <WifiOffIcon />
              <span>
                <b className="cf-saved-phone">Saved on this phone.</b>
                <b className="cf-saved-device">Saved on this device.</b> It works at the gate even with no internet.
              </span>
            </li>
            {model.email ? (
              <li>
                <MailIcon />
                <span>Sent to {model.email}</span>
              </li>
            ) : null}
            {model.whatsapp ? (
              <li>
                <ChatIcon />
                <span>Sent to WhatsApp {model.whatsapp}</span>
              </li>
            ) : null}
          </ul>
        ) : null}
        {late ? (
          <p className="cf-late-paid">
            {typeof model.totalPesewas === "number" && model.totalPesewas > 0 ? (
              <>
                Paid <MoneyText pesewas={model.totalPesewas} />
                {networkTail}.
              </>
            ) : null}
            {model.sentLine ? ` ${model.sentLine}` : null}
          </p>
        ) : null}
        {model.kind === "late_refund" ? (
          <div className="cf-receipt">
            {typeof model.ticketPesewas === "number" ? (
              <p>
                <span>Ticket price back{model.network ? ` to ${model.network}` : ""}</span>
                <MoneyText pesewas={model.ticketPesewas} />
              </p>
            ) : null}
            {typeof model.feePesewas === "number" ? (
              <p className="cf-receipt-fee">
                <span>Fees (non-refundable)</span>
                <MoneyText pesewas={model.feePesewas} />
              </p>
            ) : (
              <p className="cf-receipt-note">Fees are not refunded. The ticket price goes back to the Mobile Money wallet you paid with, within 14 working days.</p>
            )}
            {typeof model.ticketPesewas === "number" ? (
              <p className="cf-receipt-note">
                Mobile Money refunds go back within 14 working days to the wallet you paid with. We&apos;ve sent this by email and WhatsApp too.
              </p>
            ) : null}
          </div>
        ) : null}
        {model.kind === "duplicate" && typeof model.totalPesewas === "number" ? (
          <div className="cf-receipt">
            <p>
              <span>Refunded in full, fees included</span>
              <MoneyText pesewas={model.totalPesewas} />
            </p>
            <p className="cf-receipt-note">It will go back to the Mobile Money wallet you paid with, within 14 working days.</p>
          </div>
        ) : null}
        {refund ? (
          <p className="cf-help">
            <HelpIcon />
            <span>
              Need help? <a href="/help">Help centre</a>
            </span>
          </p>
        ) : null}
      </div>
      <div className="cf-actions">
        {model.kind === "duplicate" ? (
          <>
            <a className="cf-btn cf-btn-primary" href={model.ticketHref}>
              Open my ticket
            </a>
            <a className="cf-btn cf-btn-ghost" href="/search">
              Find other events
            </a>
          </>
        ) : refund ? (
          <>
            {model.slug ? (
              <a className="cf-btn cf-btn-primary" href={`/e/${model.slug}`}>
                Join the waitlist
              </a>
            ) : null}
            <a className={model.slug ? "cf-btn cf-btn-ghost" : "cf-btn cf-btn-primary"} href="/search">
              Find other events
            </a>
          </>
        ) : (
          <>
            <a className={late ? "cf-btn cf-btn-primary" : "cf-btn cf-btn-secondary"} href={model.ticketHref}>
              Open my ticket
            </a>
            {model.wallet ? (
              model.wallet.href ? (
                <a className={late ? "cf-btn cf-btn-quiet" : "cf-btn cf-btn-wallet"} href={model.wallet.href}>
                  <WalletIcon />
                  {model.wallet.label}
                </a>
              ) : (
                <button type="button" className={late ? "cf-btn cf-btn-quiet" : "cf-btn cf-btn-wallet"}>
                  <WalletIcon />
                  {model.wallet.label}
                </button>
              )
            ) : null}
            <a className="cf-btn cf-btn-ghost" href="/events">
              Explore more events
            </a>
          </>
        )}
      </div>
    </div>
  );
}
