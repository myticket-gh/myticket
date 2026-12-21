"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

import { Glyph } from "./icons";

function digitsOf(value: string): string[] {
  const chars = value.replace(/\D/g, "").slice(0, 6).split("");
  while (chars.length < 6) chars.push("");
  return chars;
}

export function ConfirmDialog({
  error = false,
  initialCode,
  closeHref,
  email = "kwesi@kasa.example",
}: {
  error?: boolean;
  initialCode: string;
  closeHref: string;
  email?: string;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState(() => digitsOf(initialCode));
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const root = dialogRef.current;
    if (!root) return;
    const focusable = root.querySelectorAll<HTMLElement>("button, a, input");
    focusable[0]?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Tab" || !root) return;
      const items = [...root.querySelectorAll<HTMLElement>("button, a, input")].filter((el) => !el.hasAttribute("disabled"));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, []);

  function write(index: number, value: string) {
    const next = [...digits];
    next[index] = value;
    setDigits(next);
  }

  function paste(text: string) {
    const chars = text.replace(/\D/g, "").slice(0, 6).split("");
    const next = ["", "", "", "", "", ""];
    chars.forEach((char, index) => {
      next[index] = char;
    });
    setDigits(next);
    refs.current[Math.min(Math.max(chars.length, 1), 6) - 1]?.focus();
  }

  return (
    <div className="mn-scrim">
      <div className="mn-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef}>
        <div className="mn-grab" aria-hidden="true" />
        <div className="mn-dialog-head">
          <h2 id={titleId}>Confirm it&apos;s you</h2>
          <Link className="mn-close" href={closeHref} aria-label="Close">
            <Glyph name="close" size={16} />
          </Link>
        </div>
        <p className="mn-dialog-lead">Needed for payout, email, cancel or refund, account delete and team changes</p>
        <p className="mn-dialog-copy">
          To change your payout account, enter the code we sent to <strong>{email}</strong>.
        </p>
        <div className={error ? "mn-otp mn-otp-bad" : "mn-otp"}>
          {digits.map((digit, index) => (
            <label key={index} className="mn-otp-cell">
              <input
                ref={(node) => {
                  refs.current[index] = node;
                }}
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Confirm code digit ${index + 1}`}
                maxLength={index === 0 ? 6 : 1}
                value={digit}
                onChange={(event) => {
                  const raw = event.target.value.replace(/\D/g, "");
                  if (raw.length > 1) {
                    paste(raw);
                    return;
                  }
                  write(index, raw.slice(-1));
                  if (raw && index < 5) refs.current[index + 1]?.focus();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Backspace" && !digits[index] && index > 0) refs.current[index - 1]?.focus();
                }}
                onPaste={(event) => {
                  event.preventDefault();
                  paste(event.clipboardData.getData("text"));
                }}
              />
            </label>
          ))}
        </div>
        {error ? (
          <p className="mn-otp-error" role="alert">
            <Glyph name="alert" size={16} />
            That code isn&apos;t right or has expired. 2 tries left.
          </p>
        ) : null}
        <div className="mn-otp-meta">
          <span>Works for 10 minutes, for this change only</span>
          {error ? (
            <button className="mn-text-btn" type="button" onClick={() => setNote("A new code is not sent from this preview.")}>
              Send a new code
            </button>
          ) : (
            <span>Resend in 0:51</span>
          )}
        </div>
        <p className="mn-dialog-hint mn-phone-only">Type or paste the whole code. Your phone or browser may fill it in.</p>
        <p className="mn-dialog-hint mn-desktop-only">Type or paste the whole code. Your browser may fill it in.</p>
        <div className="mn-dialog-links">
          <button className="mn-text-btn" type="button" onClick={() => setNote("WhatsApp codes stay off while payouts are gated.")}>
            Send by WhatsApp instead
          </button>
          <button className="mn-text-btn" type="button" onClick={() => setNote("Passkeys stay off while payouts are gated.")}>
            <Glyph name="key" size={16} /> Use a passkey
          </button>
        </div>
        <p className="mn-dialog-fine">
          A passkey uses your device&apos;s fingerprint, face or PIN, or your phone. Shown only when this device can use one.
        </p>
        <button
          className="mn-btn"
          type="button"
          onClick={() => setNote("Changing the payout account is not turned on. Nothing was sent, and no money moves.")}
        >
          Confirm
        </button>
        {note ? (
          <p className="mn-live" role="status">
            {note}
          </p>
        ) : null}
      </div>
    </div>
  );
}
