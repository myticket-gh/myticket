"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { EventShell } from "@/components/event/EventShell";
import { ticketPositionLabel } from "@/lib/tickets/pass-ui";

import { BackIcon, SendIcon, SunIcon, WalletIcon, WifiOffIcon } from "./icons";

export type PassTicketRow = { token: string; holderName: string };

export function PassScreen({
  heading,
  title,
  tickets,
  selected,
  onSelect,
  svg,
  seconds,
  backupCode,
  onShowBackup,
  googleWalletUrl = null,
  venue = "",
  whenLabel = "",
  tierName = "",
  dayLabel = "",
  asideLabel = "",
  asideValue = "",
  footerNote = "",
  walletLabel = null,
  showTransfer = false,
  onTransfer,
  offlineReady = false,
}: {
  heading: "h1" | "h2";
  title: string;
  tickets: PassTicketRow[];
  selected: number;
  onSelect?: (index: number) => void;
  svg: string;
  seconds: number | null;
  backupCode: string | null;
  onShowBackup: () => void;
  googleWalletUrl?: string | null;
  venue?: string;
  whenLabel?: string;
  tierName?: string;
  dayLabel?: string;
  asideLabel?: string;
  asideValue?: string;
  footerNote?: string;
  walletLabel?: string | null;
  showTransfer?: boolean;
  onTransfer?: () => void;
  offlineReady?: boolean;
}) {
  const Title = heading;
  const current = tickets[selected] ?? tickets[0];
  const many = tickets.length > 1;
  const tablistId = useId();
  const fromKey = useRef(false);
  const [reduced, setReduced] = useState(false);
  const fraction = seconds == null ? 1 : seconds / 30;
  const dashOffset = Math.round(896 * (1 - fraction));
  const walletText = walletLabel ?? (googleWalletUrl ? "Add to Google Wallet" : null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!fromKey.current) return;
    fromKey.current = false;
    document.getElementById(`${tablistId}-tab-${selected}`)?.focus();
  }, [selected, tablistId]);

  function move(next: number) {
    const total = tickets.length;
    if (total < 2) return;
    fromKey.current = true;
    const index = (next + total) % total;
    onSelect?.(index);
  }

  function onTabsKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(selected + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(selected - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      onSelect?.(0);
    } else if (event.key === "End") {
      event.preventDefault();
      onSelect?.(tickets.length - 1);
    }
  }

  const position = many ? ticketPositionLabel(selected, tickets.length) : "";
  const ticketLine = many ? `${tierName || "Ticket"} · ${selected + 1} of ${tickets.length}` : tierName;

  return (
    <div className={many ? "pass-screen pass-multi" : "pass-screen"}>
      <div className="pass-top">
        <button type="button" className="pass-icon pass-back" onClick={() => backToFind()} aria-label="Back">
          <BackIcon />
        </button>
        {many ? (
          <p className="pass-position" aria-live="polite">
            {position}
          </p>
        ) : (
          <span className="pass-top-gap" />
        )}
        {offlineReady ? (
          <span className="pass-offline">
            <WifiOffIcon size={many ? 16 : 14} />
            {many ? "Offline" : "Works offline"}
          </span>
        ) : (
          <span className="pass-top-gap" />
        )}
        {many ? null : (
          <button
            type="button"
            className="pass-icon"
            aria-label="Brighter screen"
            onClick={() => {
              const wake = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<unknown> } };
              void wake.wakeLock?.request("screen").catch(() => undefined);
              document.getElementById("pass-bright")?.focus();
            }}
          >
            <SunIcon />
          </button>
        )}
      </div>
      <div className="pass-card">
        <div className="pass-poster">
          <span className="pass-blob pass-blob-a" aria-hidden="true" />
          <span className="pass-blob pass-blob-b" aria-hidden="true" />
          <Title className="pass-poster-title">{title}</Title>
        </div>
        {current ? (
          <>
            <div className="pass-meta">
              <div>
                <p className="pass-k">Name</p>
                <p className="pass-v">{current.holderName}</p>
              </div>
              <div className="pass-meta-end">
                <p className="pass-k">Ticket</p>
                <p className="pass-v">{ticketLine || "Ticket"}</p>
              </div>
            </div>
            {many ? null : (
              <div className="pass-meta">
                <div>
                  <p className="pass-k">{dayLabel ? "Today" : "Date"}</p>
                  <p className="pass-v">{dayLabel || whenLabel || "Date on the ticket"}</p>
                </div>
                <div className="pass-meta-end">
                  <p className="pass-k">{asideLabel || (venue ? "Venue" : "Date")}</p>
                  <p className="pass-v">{asideValue || venue || whenLabel}</p>
                </div>
              </div>
            )}
            <div className="pass-tear" aria-hidden="true">
              <span />
              <i />
              <span />
            </div>
            <div className="pass-qr-wrap">
              <div className="qr-ring" style={{ ["--p" as string]: String(Math.round(fraction * 100)) }}>
                {seconds != null && !reduced && !many ? (
                  <svg className="qr-ring-svg" viewBox="0 0 228 228" aria-hidden="true">
                    <rect x="2" y="2" width="224" height="224" rx="19" fill="none" stroke="#E2E2E2" strokeWidth="4" />
                    <rect
                      x="2"
                      y="2"
                      width="224"
                      height="224"
                      rx="19"
                      fill="none"
                      stroke="#0E5A3A"
                      strokeWidth="4"
                      strokeDasharray="896"
                      strokeDashoffset={dashOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                ) : null}
                {svg ? (
                  <div
                    className="qr-plate"
                    role="img"
                    aria-label={
                      seconds == null
                        ? `Ticket QR code for ${current.holderName}`
                        : `Live ticket for ${current.holderName}, ${tierName || "ticket"}, code changes every 30 seconds`
                    }
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                ) : (
                  <div className="qr-plate">
                    <p>Preparing the code.</p>
                  </div>
                )}
              </div>
              {seconds == null ? (
                <p className="pass-count">This code stays the same for this event.</p>
              ) : (
                <p className="pass-count" aria-hidden="true">
                  <span className="pass-count-motion">
                    New code in <b className="countdown-num">{seconds}s</b>
                  </span>
                  <span className="pass-count-reduced">
                    Refreshes in <b className="countdown-num">{seconds} s</b>
                  </span>
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="pass-opening">Opening your ticket.</p>
        )}
      </div>
      {many ? (
        <div
          className="pass-tabs"
          role="tablist"
          aria-label="Tickets"
          id={tablistId}
          onKeyDown={onTabsKey}
        >
          {tickets.map((ticket, index) => (
            <button
              key={ticket.token}
              type="button"
              role="tab"
              className="pass-tab"
              aria-selected={index === selected}
              id={`${tablistId}-tab-${index}`}
              aria-label={`${ticket.holderName}, ${ticketPositionLabel(index, tickets.length)}`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => onSelect?.(index)}
            >
              <i />
            </button>
          ))}
        </div>
      ) : null}
      {many ? <p className="pass-friend">Your friend can come in with you, or you can send this ticket so they get their own.</p> : null}
      {many ? null : (
        <div className="pass-backup">
          <p>Backup code for the gate</p>
          <button type="button" className="pass-backup-btn" onClick={onShowBackup}>
            Show backup code
          </button>
          {backupCode ? (
            <p className="backup-code">
              Backup code <span>{backupCode}</span>
            </p>
          ) : null}
        </div>
      )}
      {many ? null : (
        <p className="pass-bright" id="pass-bright" tabIndex={-1}>
          Screenshots won&apos;t scan. Turn your brightness up and show this live screen.
        </p>
      )}
      <div className="pass-actions">
        {many && showTransfer ? (
          <button type="button" className="cf-btn cf-btn-send" onClick={onTransfer}>
            <SendIcon />
            Send ticket {selected + 1} to a friend
          </button>
        ) : null}
        {!many && walletText && googleWalletUrl ? (
          <div className="pass-action-row">
            <a className="cf-btn cf-btn-wallet" href={googleWalletUrl}>
              <WalletIcon size={18} />
              {walletText}
            </a>
            {showTransfer ? (
              <button type="button" className="cf-btn cf-btn-transfer" onClick={onTransfer}>
                <SendIcon />
                Transfer
              </button>
            ) : null}
          </div>
        ) : null}
        {!many && showTransfer && !googleWalletUrl ? (
          <button type="button" className="cf-btn cf-btn-transfer" onClick={onTransfer}>
            <SendIcon />
            Transfer
          </button>
        ) : null}
        {!many && walletText && googleWalletUrl ? (
          <p className="pass-wallet-note">Wallet pass is a backup. Your live ticket here is safest.</p>
        ) : null}
        {footerNote ? <p className="pass-wallet-note">{footerNote}</p> : null}
      </div>
    </div>
  );
}

function backToFind() {
  if (window.history.length > 1) window.history.back();
  else window.location.assign("/find");
}

export function PassFrame({ children, screen }: { children: ReactNode; screen?: string }) {
  return (
    <EventShell>
      <main className="pass-fixed" data-buyer-screen={screen}>
        {children}
      </main>
    </EventShell>
  );
}
