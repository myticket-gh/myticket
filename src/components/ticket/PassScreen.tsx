import type { ReactNode } from "react";

export type PassTicketRow = { token: string; holderName: string };

export function PassScreen({
  heading,
  title,
  example = false,
  tickets,
  selected,
  onSelect,
  svg,
  seconds,
  backupCode,
  onShowBackup,
  googleWalletUrl = null,
}: {
  heading: "h1" | "h2";
  title: string;
  example?: boolean;
  tickets: PassTicketRow[];
  selected: number;
  onSelect?: (index: number) => void;
  svg: string;
  seconds: number | null;
  backupCode: string | null;
  onShowBackup: () => void;
  googleWalletUrl?: string | null;
}) {
  const Title = heading;
  const current = tickets[selected] ?? tickets[0];
  const ring = seconds === null ? 100 : Math.round((seconds / 30) * 100);
  const keepHeading = heading === "h1" ? "h2" : "h3";
  const Keep = keepHeading;

  return (
    <div className="pass-screen">
      {example ? <p className="badge">Example</p> : null}
      <Title>{title}</Title>
      {current ? (
        <div className="pass-grid">
          <div className="qr-ring" style={{ ["--p" as string]: String(ring) }}>
            {svg ? (
              <div
                className="qr-plate"
                role="img"
                aria-label={seconds === null ? `Ticket QR code for ${current.holderName}` : `Live ticket QR code for ${current.holderName}`}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            ) : (
              <div className="qr-plate">
                <p>Preparing the code.</p>
              </div>
            )}
          </div>
          <div className="pass-copy">
            <p>{current.holderName}</p>
            <p>Turn your brightness up and show this live screen.</p>
            {seconds === null ? (
              <p>This code stays the same for this event.</p>
            ) : (
              <p aria-hidden="true">
                New code in <span className="countdown-num">{String(seconds).padStart(2, "0")}</span>s
              </p>
            )}
          </div>
        </div>
      ) : (
        <p>Opening your ticket.</p>
      )}
      {tickets.length > 1 ? (
        <ul className="ticket-list">
          {tickets.map((ticket, index) => (
            <li key={ticket.token}>
              <button
                type="button"
                className="ticket-row"
                aria-current={index === selected ? "true" : undefined}
                onClick={() => onSelect?.(index)}
              >
                <span className="ticket-index">{index + 1}</span>
                <span className="ticket-name">{ticket.holderName}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <section className="home-tip">
        <Keep>Keep this ticket on your phone</Keep>
        <p>Open this page once while you have internet, before you leave home, so it works with no signal.</p>
        <ol>
          <li>On iPhone, tap Share, then Add to Home Screen.</li>
          <li>On Android, open the browser menu, then Add to Home screen.</li>
        </ol>
      </section>
      {googleWalletUrl ? (
        <p className="wallet-save">
          <a href={googleWalletUrl}>
            {/* Google's badge is served unchanged. next/image would rewrite it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/wallet/enUS_add_to_google_wallet_add-wallet-badge.svg" alt="Add to Google Wallet" />
          </a>
        </p>
      ) : null}
      <button type="button" className="btn btn-quiet" onClick={onShowBackup}>
        Show backup code
      </button>
      {backupCode ? (
        <p className="backup-code">
          Backup code <span>{backupCode}</span>
        </p>
      ) : null}
    </div>
  );
}

export function PassFrame({ children }: { children: ReactNode }) {
  return <main className="screen pass-screen">{children}</main>;
}
