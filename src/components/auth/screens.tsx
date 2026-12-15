"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { PROFILE_CITIES, formatNationalPhone } from "@/lib/auth/profile";
import { footerHref } from "@/lib/nav/public-links";

import { AuthShell } from "./AuthShell";
import {
  AlertIcon,
  BackIcon,
  ChatIcon,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  GhanaFlag,
  HelpIcon,
  KeyIcon,
  SearchIcon,
  ShieldIcon,
  SlidersIcon,
} from "./icons";

function HelpLine() {
  return (
    <p className="si-assist">
      <HelpIcon />
      <span>
        Need help? <Link href={footerHref.help}>Help centre</Link>
      </span>
    </p>
  );
}

export function WhatsAppCodeScreen({
  preview = false,
  phoneLabel,
  digits,
  onDigits,
  onChangeNumber,
  changing,
  national,
  onNational,
  note,
  onBack,
}: {
  preview?: boolean;
  phoneLabel: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  onChangeNumber?: () => void;
  changing?: boolean;
  national?: string;
  onNational?: (value: string) => void;
  note?: string;
  onBack?: () => void;
}) {
  return (
    <AuthShell preview={preview} nav="public" layout="narrow" onBack={onBack}>
      <div className="si-deskback">
        <button type="button" className="si-iconbtn" aria-label="Back" onClick={onBack}>
          <BackIcon />
        </button>
      </div>
      <div className="si-chat" aria-hidden="true">
        <ChatIcon />
      </div>
      <h1 className="si-h1">Check WhatsApp</h1>
      <p className="si-lead">
        {preview ? (
          <>
            We sent a 6-digit code to
            <br />
            <span className="si-phone-line">
              <b className="si-num">{phoneLabel}</b> on WhatsApp ·{" "}
              <button type="button" className="si-link si-inline" onClick={onChangeNumber}>
                Change
              </button>
            </span>
          </>
        ) : (
          <>
            WhatsApp codes aren&apos;t available yet, so nothing was sent to{" "}
            <span className="si-phone-line">
              <b className="si-num">{phoneLabel || "your number"}</b>.{" "}
              <button type="button" className="si-link si-inline" onClick={onChangeNumber}>
                Change
              </button>
            </span>
          </>
        )}
      </p>
      {changing ? (
        <label className="si-field" style={{ marginTop: 12 }}>
          <span className="si-prefix">
            <GhanaFlag /> +233
          </span>
          <span className="si-rule" />
          <input
            inputMode="numeric"
            autoComplete="tel"
            aria-label="WhatsApp number"
            placeholder="24 000 0000"
            value={national ?? ""}
            onChange={(event) => onNational?.(formatNationalPhone(event.target.value))}
          />
        </label>
      ) : null}
      <Otp digits={digits} onDigits={onDigits} label="WhatsApp code" />
      <p className="si-meta">
        <span>Code expires in 10 minutes</span>
        <span>
          Resend in <span className="si-num">0:42</span>
        </span>
      </p>
      <p className="si-note">
        <span className="si-phone-only">Type or paste the whole code. Your phone or browser may fill it in.</span>
        <span className="si-desk-only">Type or paste the whole code. Your browser may fill it in.</span>
      </p>
      {note ? (
        <p className="si-status" role="status">
          {note}
        </p>
      ) : null}
      <Link className="si-link si-center" href="/auth/sign-in">
        Use email instead
      </Link>
      <HelpLine />
    </AuthShell>
  );
}

export function ProfileScreen({
  preview = false,
  error = false,
  greeting,
  signedLine,
  name,
  onName,
  national,
  onNational,
  city,
  onCity,
  reminders,
  onReminders,
  note,
  onSubmit,
  onBack,
}: {
  preview?: boolean;
  error?: boolean;
  greeting: string;
  signedLine: string;
  name: string;
  onName?: (value: string) => void;
  national: string;
  onNational?: (value: string) => void;
  city: string;
  onCity?: (value: string) => void;
  reminders: boolean;
  onReminders?: (value: boolean) => void;
  note?: string;
  onSubmit?: () => void;
  onBack?: () => void;
}) {
  const button = (key: string) => (
    <button key={key} type="button" className="si-btn" disabled={error} onClick={onSubmit}>
      Create account
    </button>
  );
  return (
    <AuthShell preview={preview} nav="setup" phoneTitle="Create account" step="2 of 2" onBack={onBack} bar={button("bar")}>
      <div className="si-grid">
        <div className="si-fill">
          <h2 className="si-h2">{greeting}</h2>
          <p className="si-sub">{signedLine}</p>
          <label className="si-label" htmlFor="si-name">
            Full name
          </label>
          <div className="si-field">
            <input id="si-name" autoComplete="name" value={name} onChange={(event) => onName?.(event.target.value)} readOnly={!onName} />
          </div>
          <div className="si-label">
            <label htmlFor="si-phone">Phone number</label>
            <span>Required</span>
          </div>
          <div className={error ? "si-field si-bad-field" : preview ? "si-field si-focus" : "si-field"}>
            <span className="si-prefix">
              <GhanaFlag /> +233
            </span>
            <span className="si-rule" />
            <input
              id="si-phone"
              className="si-num"
              inputMode="tel"
              autoComplete="tel"
              placeholder="24 000 0000"
              value={national}
              onChange={(event) => onNational?.(formatNationalPhone(event.target.value))}
              readOnly={!onNational}
              aria-invalid={error}
              aria-describedby={error ? "si-phone-error" : "si-phone-help"}
            />
          </div>
          {error ? (
            <p className="si-error si-missing" id="si-phone-error" role="alert">
              <AlertIcon />
              <span>Add your phone number to continue. It&apos;s your backup at the gate.</span>
            </p>
          ) : (
            <p className="si-help" id="si-phone-help">
              For your tickets on WhatsApp and as a backup at the gate (name + phone). We&apos;ll send a WhatsApp code to check it.
            </p>
          )}
          <label className="si-label" htmlFor="si-city">
            Your city
          </label>
          <div className="si-field">
            <select id="si-city" value={city} onChange={(event) => onCity?.(event.target.value)}>
              {PROFILE_CITIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronIcon />
          </div>
          {error ? null : (
            <label className="si-check">
              <input type="checkbox" checked={reminders} onChange={(event) => onReminders?.(event.target.checked)} />
              <span className="si-box">{reminders ? <CheckIcon /> : null}</span>
              <span>Send ticket reminders to my WhatsApp</span>
            </label>
          )}
          {note ? (
            <p className="si-status" role="status">
              {note}
            </p>
          ) : null}
        </div>
        <aside className="si-aside">{button("aside")}</aside>
      </div>
    </AuthShell>
  );
}

export function VerifyScreen({
  preview = false,
  wrong = false,
  signedName = "Ama",
  phoneLabel,
  digits,
  onDigits,
  onChangeNumber,
  onResend,
  note,
  onSubmit,
  onBack,
}: {
  preview?: boolean;
  wrong?: boolean;
  signedName?: string;
  phoneLabel: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  onChangeNumber?: () => void;
  onResend?: () => void;
  note?: string;
  onSubmit?: () => void;
  onBack?: () => void;
}) {
  const label = wrong ? "Try again" : "Verify and create account";
  const button = (key: string) => (
    <button key={key} type="button" className="si-btn" onClick={onSubmit}>
      {label}
    </button>
  );
  return (
    <AuthShell preview={preview} nav="signed" phoneTitle="Create account" step="2 of 2" signedName={signedName} onBack={onBack} bar={button("bar")}>
      <div className="si-grid">
        <div className="si-fill">
          <h2 className="si-h2">Check your WhatsApp</h2>
          <p className="si-sub">
            {preview ? (
              <>
                We sent a 6-digit code to <b className="si-num">{phoneLabel}</b>. Codes last 10 minutes.
              </>
            ) : (
              <>
                Nothing was sent to <b className="si-num">{phoneLabel || "your number"}</b>. WhatsApp codes aren&apos;t available yet.
              </>
            )}
          </p>
          <Otp digits={digits} onDigits={onDigits} bad={wrong} label="WhatsApp code" />
          {wrong ? (
            <p className="si-error si-danger-text" role="alert">
              <AlertIcon />
              <span>That code isn&apos;t right. 2 tries left.</span>
            </p>
          ) : (
            <p className="si-meta">
              <span>
                Resend in <span className="si-num">0:42</span>
              </span>
            </p>
          )}
          {wrong ? (
            <div className="si-actions">
              <button type="button" className="si-link" onClick={onResend}>
                Send a new code
              </button>
              <button type="button" className="si-link" onClick={onChangeNumber}>
                Change number
              </button>
            </div>
          ) : (
            <button type="button" className="si-link si-drop" onClick={onChangeNumber}>
              Change number
            </button>
          )}
          {wrong ? null : (
            <p className="si-row">
              <ShieldIcon />
              <span>This number gets your tickets on WhatsApp and is a backup at the gate. You can also sign in with a code sent to it on WhatsApp.</span>
            </p>
          )}
          {note ? (
            <p className="si-status" role="status">
              {note}
            </p>
          ) : null}
          <HelpLine />
        </div>
        <aside className="si-aside">{button("aside")}</aside>
      </div>
    </AuthShell>
  );
}

export function Otp({
  digits,
  onDigits,
  bad = false,
  label,
}: {
  digits: string[];
  onDigits?: (next: string[]) => void;
  bad?: boolean;
  label: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const boxes = digits.length === 6 ? digits : ["", "", "", "", "", ""];

  function write(index: number, value: string) {
    if (!onDigits) return;
    const next = [...boxes];
    next[index] = value;
    onDigits(next);
  }

  function onPaste(text: string) {
    if (!onDigits) return;
    const chars = text.replace(/\D/g, "").slice(0, 6).split("");
    const next = ["", "", "", "", "", ""];
    chars.forEach((char, index) => {
      next[index] = char;
    });
    onDigits(next);
    refs.current[Math.min(chars.length, 5)]?.focus();
  }

  if (!onDigits) {
    return (
      <div className={bad ? "si-otp si-bad" : "si-otp"} aria-hidden="true">
        {boxes.map((digit, index) => (
          <span key={index} className="si-otp-cell">
            {digit}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className={bad ? "si-otp si-bad" : "si-otp"}>
      {boxes.map((digit, index) => (
        <label key={index} className="si-otp-cell">
        <input
          ref={(node) => {
            refs.current[index] = node;
          }}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`${label} digit ${index + 1}`}
          maxLength={1}
          value={digit}
          onChange={(event) => {
            const raw = event.target.value.replace(/\D/g, "");
            if (raw.length > 1) {
              onPaste(raw);
              return;
            }
            write(index, raw.slice(-1));
            if (raw && index < 5) refs.current[index + 1]?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !boxes[index] && index > 0) refs.current[index - 1]?.focus();
          }}
          onPaste={(event) => {
            event.preventDefault();
            onPaste(event.clipboardData.getData("text"));
          }}
        />
        </label>
      ))}
    </div>
  );
}

const FEATURED = [
  { art: "si-ink", title: "ACCRA SUNSET SESSIONS", when: "SAT 19 DEC · 4 PM", name: "Accra Sunset Sessions", where: "Skybar 25 · by Kasa Collective", price: "from GH¢ 271.80" },
  { art: "si-gold", title: "HIGHLIFE", when: "SAT 12 DEC · 7 PM", name: "Kumasi Highlife Night", where: "Kumasi Cultural Centre · by Ashanti Sounds", price: "from GH¢ 55.58" },
  { art: "si-green", title: "TAKORADI BEACH JAM", when: "SAT 19 DEC · 1 PM", name: "Takoradi Beach Jam", where: "Harbour View Beach · by West Vibes", price: "from GH¢ 88.02" },
];

const WEEKEND = [
  { when: "Sat 5 Dec · 8 PM", name: "Laugh Out Loud Accra", where: "National Theatre", price: "GH¢ 131.58" },
  { when: "Sat 5 Dec · 11 AM", name: "Jamestown Art Walk", where: "Jamestown Lighthouse", price: "Free" },
  { when: "Sun 6 Dec · 10 AM", name: "Aburi Breakfast", where: "Aburi Gardens", price: "GH¢ 88.02" },
  { when: "Sat 5 Dec · 9 PM", name: "Hearts of Oak vs Kotoko", where: "Accra Sports Stadium", price: "GH¢ 45.00" },
];

export function PasskeyScreen({
  preview = false,
  note,
  onAdd,
  onDismiss,
}: {
  preview?: boolean;
  note?: string;
  onAdd?: () => void;
  onDismiss?: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const panel = node;
    const previously = document.activeElement;
    panel.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss?.();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...panel.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea")].filter(
        (el) => !el.hasAttribute("disabled"),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previously instanceof HTMLElement) previously.focus();
    };
  }, [onDismiss]);

  return (
    <div className="si-root si-pass" data-preview={preview ? "true" : "false"}>
      <div className="si-chrome" />
      <header className="si-deskbar" inert>
        <Link className="si-word" href="/">
          My Ticket
        </Link>
        <span className="si-muted-label">Setting up your account</span>
      </header>
      <header className="si-homehead" inert>
        <Link className="si-word" href="/">
          My Ticket
        </Link>
        <span className="si-spacer" />
        <Link className="si-sell" href="/#sell">
          Sell tickets
        </Link>
        <span className="si-avatar" aria-hidden="true">
          A
        </span>
      </header>
      <div className="si-phonehome" inert aria-hidden="true">
        <div className="si-discover">
          <h2>
            What&apos;s on in
            <br />
            <em>Accra</em>
          </h2>
          <div className="si-search">
            <SearchIcon />
            <span>Search events, artists, venues</span>
            <span className="si-filters">
              <SlidersIcon />
              <span className="si-count">2</span>
            </span>
          </div>
          <div className="si-poster">
            ACCRA
            <br />
            SUNSET
            <br />
            SESSIONS
          </div>
        </div>
      </div>
      <div className="si-deskhome" inert aria-hidden="true">
        <h2>Discover</h2>
        <p className="si-kicker">Concerts, church programmes, parties and food. All-in prices, pay with MoMo or card.</p>
        <div className="si-chips">
          <span className="si-chip si-on">Accra</span>
          <span className="si-chip">Kumasi</span>
          <span className="si-grow" />
          <span className="si-chip">Pick a date</span>
        </div>
        <section className="si-section">
          <h3>Featured</h3>
          <div className="si-cards">
            {FEATURED.map((event) => (
              <article className="si-event" key={event.name}>
                <div className={`si-art ${event.art}`}>{event.title}</div>
                <p className="si-when">{event.when}</p>
                <p>
                  <b>{event.name}</b>
                </p>
                <p>{event.where}</p>
                <p>{event.price}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="si-section">
          <h3>This weekend in Accra</h3>
          <div className="si-cards">
            {WEEKEND.map((event) => (
              <article className="si-event" key={event.name}>
                <p className="si-when">{event.when}</p>
                <p>
                  <b>{event.name}</b>
                </p>
                <p>{event.where}</p>
                <p>{event.price}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="si-section">
          <h3>Browse by category</h3>
          <div className="si-cats">
            {[
              ["Music", "12 events"],
              ["Party", "8 events"],
              ["Church", "6 events"],
              ["Conference", "4 events"],
              ["Comedy", "5 events"],
              ["Sports", "3 events"],
              ["Arts", "7 events"],
              ["Free", "9 events"],
            ].map(([name, count]) => (
              <div className="si-cat" key={name}>
                {name}
                <span>{count}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="si-section">
          <h3>Explore cities</h3>
          <div className="si-cities">
            {["Accra", "Kumasi", "Tema", "Takoradi"].map((city) => (
              <div className="si-city" key={city}>
                {city.slice(0, 2).toUpperCase()}
              </div>
            ))}
          </div>
        </section>
        <section className="si-section si-split">
          <div className="si-panel">
            <h3>Host your event</h3>
            <p>Free events in minutes. Paid tickets with MoMo or card. Buyers pay the fees, you see your ticket price.</p>
          </div>
          <div className="si-panel">
            <h3>Pay the way Ghana pays</h3>
            <p>MTN MoMo, Telecel Cash, AT Money or a card. Secured by Paystack.</p>
          </div>
        </section>
        <section className="si-section">
          <h3>Questions</h3>
          <div className="si-qs">
            <div className="si-q">How do I pay with MoMo?</div>
            <div className="si-q">Do I need an account?</div>
            <div className="si-q">Is the price final?</div>
            <div className="si-q">Can I get a refund?</div>
            <div className="si-q">How do I sell tickets?</div>
          </div>
        </section>
      </div>
      <button type="button" className="si-scrim" aria-label="Close passkey offer" onClick={onDismiss} />
      <div
        className="si-offer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="si-passkey-title"
        tabIndex={-1}
        ref={dialog}
      >
        <div className="si-grab" />
        <button type="button" className="si-iconbtn si-offer-x" aria-label="Close" onClick={onDismiss}>
          <CloseIcon />
        </button>
        <div className="si-key" aria-hidden="true">
          <KeyIcon />
        </div>
        <div className="si-offer-copy">
          <h2 id="si-passkey-title">Skip the code next time</h2>
          <p>Add a passkey and sign in with your device&apos;s fingerprint, face or PIN, or your phone. Nothing to remember, and the email code always still works.</p>
        </div>
        {note ? (
          <p className="si-status" role="status">
            {note}
          </p>
        ) : null}
        <div className="si-offer-actions">
          <button type="button" className="si-btn si-secondary" onClick={onAdd}>
            Add a passkey
          </button>
          <button type="button" className="si-btn si-quiet" onClick={onDismiss}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
