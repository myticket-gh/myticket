"use client";

import Link from "next/link";
import { useRef } from "react";

import { SAMPLE_EMAIL } from "@/lib/auth/front-door";
import { footerHref } from "@/lib/nav/public-links";

import {
  AlertIcon,
  ChatIcon,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  EyeIcon,
  GoogleMark,
  InfoIcon,
  KeyIcon,
  LinkIcon,
  MailIcon,
  SearchIcon,
  ShieldIcon,
} from "./icons";
import { FrontDoorShell, HelpLine } from "./Shell";

const EMPTY = ["", "", "", "", "", ""];

export function OtpBoxes({
  digits,
  onDigits,
  bad = false,
  focusIndex,
  label,
}: {
  digits: string[];
  onDigits?: (next: string[]) => void;
  bad?: boolean;
  focusIndex?: number;
  label: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const boxes = digits.length === 6 ? digits : EMPTY;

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
      <div className={bad ? "af-otp af-bad" : "af-otp"} aria-hidden="true">
        {boxes.map((digit, index) => (
          <span key={index} className={focusIndex === index ? "af-otp-cell af-on" : "af-otp-cell"}>
            {digit}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className={bad ? "af-otp af-bad" : "af-otp"}>
      {boxes.map((digit, index) => (
        <label key={index} className={focusIndex === index ? "af-otp-cell af-on" : "af-otp-cell"}>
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

function MockKeyboard() {
  return (
    <div className="af-kb" aria-hidden="true">
      <div className="af-kb-from">
        From Mail <span style={{ marginLeft: 6, fontVariantNumeric: "tabular-nums" }}>482019</span>
      </div>
      <div className="af-kb-grid">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((key) => (
          <span key={key || "blank"}>{key}</span>
        ))}
      </div>
    </div>
  );
}

export function SignInSheet({
  preview = false,
  standalone = false,
  email,
  onEmail,
  onGoogle,
  onSend,
  busy = false,
  note,
  onClose,
}: {
  preview?: boolean;
  /** Live /auth/sign-in: a focused page, never a sheet over a Discover backdrop. */
  standalone?: boolean;
  email: string;
  onEmail?: (value: string) => void;
  onGoogle?: () => void;
  onSend?: () => void;
  busy?: boolean;
  note?: string;
  onClose?: () => void;
}) {
  if (standalone) {
    return (
      <FrontDoorShell preview={preview} phoneTitle="Sign in" deskTitle="Sign in" onBack={onClose} backHref="/">
        <section className="af-signin-card" aria-labelledby="af-signin-title">
          <h2 className="af-h2" id="af-signin-title">
            Sign in or create an account
          </h2>
          <p className="af-sub">One account to keep your tickets, saved events and receipts, and to sell tickets.</p>
          <form
            className="af-signin-form"
            onSubmit={(event) => {
              event.preventDefault();
              onSend?.();
            }}
          >
            <button type="button" className="af-gbtn" onClick={onGoogle} disabled={busy}>
              <GoogleMark />
              Continue with Google
            </button>
            <div className="af-or">or</div>
            <label className="af-label" htmlFor="af-email">
              Email
            </label>
            <div className="af-field">
              <input
                id="af-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                placeholder="ama.mensah@gmail.com"
                onChange={(event) => onEmail?.(event.target.value)}
              />
            </div>
            <button type="submit" className="af-btn af-ink" style={{ marginTop: 12 }} disabled={busy}>
              Email me a code
            </button>
          </form>
          <Link className="af-btn af-ghost" href="/auth/sign-in/whatsapp">
            <ChatIcon />
            Use WhatsApp instead
          </Link>
          <div className="af-more">
            <Link href="/auth/sign-in/more">
              More options <ChevronIcon />
            </Link>
          </div>
          <p className="af-legal">
            By continuing you agree to the <Link href={footerHref.terms}>Terms</Link> and{" "}
            <Link href={footerHref.privacy}>Privacy policy</Link>.
          </p>
          {note ? (
            <p className="af-status" role="status">
              {note}
            </p>
          ) : null}
        </section>
      </FrontDoorShell>
    );
  }

  return (
    <FrontDoorShell preview={preview} sheet layout="wide" onBack={onClose} backHref="/">
      <button type="button" className="af-sheet-scrim" aria-label="Close" onClick={onClose} />
      <div className="af-sheet" role="dialog" aria-modal="true" aria-labelledby="af-signin-title">
        <div className="af-grab" />
        <div className="af-sheet-h">
          <button type="button" className="af-iconbtn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <div className="af-sheet-body">
          <h1 className="af-h2" id="af-signin-title">
            Sign in or create an account
          </h1>
          <p className="af-sub">One account to keep your tickets, saved events and receipts, and to sell tickets.</p>
          <button type="button" className="af-gbtn" onClick={onGoogle} disabled={busy}>
            <GoogleMark />
            Continue with Google
          </button>
          <div className="af-or">or</div>
          <label className="af-label" htmlFor="af-email">
            Email
          </label>
          <div className={preview ? "af-field af-focus" : "af-field"}>
            <input
              id="af-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              placeholder={preview ? undefined : "ama.mensah@gmail.com"}
              onChange={(event) => onEmail?.(event.target.value)}
              readOnly={preview}
            />
          </div>
          <button type="button" className="af-btn af-ink" style={{ marginTop: 12 }} onClick={onSend} disabled={busy}>
            Email me a code
          </button>
          <Link className="af-btn af-ghost" href="/auth/sign-in/whatsapp">
            <ChatIcon />
            Use WhatsApp instead
          </Link>
          <div className="af-more">
            <Link href="/auth/sign-in/more">
              More options <ChevronIcon />
            </Link>
          </div>
          <p className="af-legal">
            By continuing you agree to the <Link href={footerHref.terms}>Terms</Link> and{" "}
            <Link href={footerHref.privacy}>Privacy policy</Link>.
          </p>
          {note ? (
            <p className="af-status" role="status">
              {note}
            </p>
          ) : null}
        </div>
      </div>
    </FrontDoorShell>
  );
}

export function EmailCodeScreen({
  preview = false,
  email,
  digits,
  onDigits,
  onChange,
  onBack,
  waitLabel = "0:42",
  note,
  keyboard = false,
}: {
  preview?: boolean;
  email: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  onChange?: () => void;
  onBack?: () => void;
  waitLabel?: string;
  note?: string;
  keyboard?: boolean;
}) {
  return (
    <FrontDoorShell preview={preview} phoneTitle="" deskTitle="" onBack={onBack} backHref="/auth/sign-in">
      <div className="af-fill">
        <div className="af-mail">
          <MailIcon />
        </div>
        <h2 className="af-h1">Check your email</h2>
        <p className="af-lead">
          We sent a 6-digit code to
          <br />
          <b>{email}</b> ·{" "}
          <button type="button" className="af-link" onClick={onChange}>
            Change
          </button>
        </p>
        <OtpBoxes digits={digits} onDigits={onDigits} focusIndex={preview ? 4 : undefined} label="Email code" />
        <p className="af-meta">
          <span>Code expires in 10 minutes</span>
          <span>
            Resend in <span style={{ fontVariantNumeric: "tabular-nums" }}>{waitLabel}</span>
          </span>
        </p>
        <p className="af-note af-flat">
          <InfoIcon />
          <span>
            <span className="af-phone-only">
              The email also has a Sign in button: click it to skip the code. Your phone may offer to fill the code in.
              Can&apos;t find it? Check Spam or Promotions.
            </span>
            <span className="af-desk-only">
              The email also has a Sign in button: click it to skip the code. You can paste it into any box. Can&apos;t
              find it? Check Spam or Promotions.
            </span>
          </span>
        </p>
        {note ? (
          <p className="af-status" role="status">
            {note}
          </p>
        ) : null}
      </div>
      {keyboard ? <MockKeyboard /> : null}
    </FrontDoorShell>
  );
}

export function WrongCodeScreen({
  preview = false,
  email,
  digits,
  onDigits,
  triesLeft = 2,
  onResend,
  onChange,
  onBack,
}: {
  preview?: boolean;
  email: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  triesLeft?: number;
  onResend?: () => void;
  onChange?: () => void;
  onBack?: () => void;
}) {
  return (
    <FrontDoorShell preview={preview} phoneTitle="Enter your code" deskTitle="Enter your code" onBack={onBack} backHref="/auth/sign-in">
      <div className="af-fill">
        <p className="af-sub">Sent to {email}</p>
        <OtpBoxes digits={digits} onDigits={onDigits} bad label="Email code" />
        <p className="af-error" role="alert">
          <AlertIcon />
          <span>
            That code isn&apos;t right. {triesLeft} {triesLeft === 1 ? "try" : "tries"} left.
          </span>
        </p>
        <button type="button" className="af-btn" style={{ marginTop: 16 }} onClick={onResend}>
          Send a new code
        </button>
        <button type="button" className="af-center" onClick={onChange}>
          Use a different email
        </button>
        <HelpLine />
      </div>
    </FrontDoorShell>
  );
}

export function MoreOptionsScreen({
  preview = false,
  email,
  password,
  showPassword = false,
  onEmail,
  onPassword,
  onTogglePassword,
  onSubmit,
  onPasskey,
  onBack,
  note,
  busy = false,
}: {
  preview?: boolean;
  email: string;
  password: string;
  showPassword?: boolean;
  onEmail?: (value: string) => void;
  onPassword?: (value: string) => void;
  onTogglePassword?: () => void;
  onSubmit?: () => void;
  onPasskey?: () => void;
  onBack?: () => void;
  note?: string;
  busy?: boolean;
}) {
  return (
    <FrontDoorShell preview={preview} phoneTitle="More options" deskTitle="More options" onBack={onBack} backHref="/auth/sign-in">
      <h2 className="af-h2">Sign in with a password</h2>
      <form
        className="af-more-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
      <label className="af-label" htmlFor="af-more-email">
        Email
      </label>
      <div className="af-field">
        <input
          id="af-more-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => onEmail?.(event.target.value)}
          readOnly={preview}
        />
      </div>
      <label className="af-label" htmlFor="af-more-password">
        Password
      </label>
      <div className={preview ? "af-field af-focus" : "af-field"}>
        <input
          id="af-more-password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(event) => onPassword?.(event.target.value)}
          readOnly={preview}
        />
        <button type="button" className="af-eye" aria-label={showPassword ? "Hide password" : "Show password"} onClick={onTogglePassword}>
          <EyeIcon />
        </button>
      </div>
      <p style={{ marginTop: 10 }}>
        <Link className="af-link" href="/auth/sign-in">
          Forgot password or don&apos;t have one? Use an email code
        </Link>
      </p>
      <button
        type={preview ? "button" : "submit"}
        className="af-btn af-more-submit"
        onClick={preview ? onSubmit : undefined}
        disabled={busy}
      >
        Sign in
      </button>
      </form>
      <div className="af-or">or</div>
      <div className="af-passkey">
        <button type="button" className="af-link" onClick={onPasskey}>
          <KeyIcon /> Use a passkey
        </button>
        <p className="af-tiny">Uses your device&apos;s fingerprint, face or PIN, or your phone. Only shown when this device can use one.</p>
      </div>
      {note ? (
        <p className="af-status" role="status">
          {note}
        </p>
      ) : null}
    </FrontDoorShell>
  );
}

export function TapLinkScreen({
  preview = false,
  email,
  onContinue,
  onCancel,
  onBack,
}: {
  preview?: boolean;
  email?: string;
  onContinue?: () => void;
  onCancel?: () => void;
  onBack?: () => void;
}) {
  const shownEmail = email ?? (preview ? SAMPLE_EMAIL : undefined);
  const actions = (
    <>
      <button type="button" className="af-btn af-ink" onClick={onContinue}>
        Sign in here
      </button>
      <button type="button" className="af-btn af-quiet" onClick={onCancel}>
        Cancel, it wasn&apos;t me
      </button>
    </>
  );
  return (
    <FrontDoorShell
      preview={preview}
      layout="wide"
      phoneTitle=""
      deskTitle=""
      onBack={onBack}
      backHref="/auth/sign-in"
      bar={actions}
    >
      <div className="af-a2l">
        <div className="af-fill">
          <div className="af-mail">
            <LinkIcon />
          </div>
          <h2 className="af-h1">Sign in on this browser?</h2>
          <p className="af-lead">
            This sign-in link
            {shownEmail ? (
              <>
                {" "}
                for <b>{shownEmail}</b>
              </>
            ) : null}{" "}
            was asked for on another browser (Chrome on Windows, 2 minutes ago).
          </p>
          <p className="af-row">
            <ShieldIcon />
            <span>Only continue if you asked for it. Links work once and last 10 minutes.</span>
          </p>
          <HelpLine />
        </div>
        <aside className="af-aside">{actions}</aside>
      </div>
    </FrontDoorShell>
  );
}

export function FindContactScreen({
  preview = false,
  contact,
  onContact,
  onSend,
  onBack,
  busy = false,
  note,
}: {
  preview?: boolean;
  contact: string;
  onContact?: (value: string) => void;
  onSend?: () => void;
  onBack?: () => void;
  busy?: boolean;
  note?: string;
}) {
  const action = (
    <button type="button" className="af-btn af-ink" onClick={onSend} disabled={busy}>
      Send code
    </button>
  );
  return (
    <FrontDoorShell
      preview={preview}
      layout="wide"
      phoneTitle="Find my tickets"
      deskTitle="Find my tickets"
      current="tickets"
      showSignIn
      onBack={onBack}
      backHref="/"
      bar={action}
    >
      <div className="af-split">
        <div>
          <p className="af-lead" style={{ color: "var(--af-ink)", marginTop: 8 }}>
            Bought as a guest or lost the email? Enter the email or WhatsApp number you used at checkout.
          </p>
          <label className="af-label" htmlFor="af-find-contact">
            Email or phone
          </label>
          <div className={preview ? "af-field af-focus" : "af-field"}>
            <input
              id="af-find-contact"
              value={contact}
              autoComplete="username"
              onChange={(event) => onContact?.(event.target.value)}
              readOnly={preview}
            />
          </div>
          <p className="af-help">We&apos;ll send a 6-digit code. Phone numbers get it on WhatsApp.</p>
          {note ? (
            <p className="af-status" role="status">
              {note}
            </p>
          ) : null}
        </div>
        <aside className="af-aside">{action}</aside>
      </div>
    </FrontDoorShell>
  );
}

export function FindCodeScreen({
  preview = false,
  email,
  digits,
  onDigits,
  onChange,
  onBack,
  waitLabel = "0:42",
  busy = false,
  onVerify,
}: {
  preview?: boolean;
  email: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  onChange?: () => void;
  onBack?: () => void;
  waitLabel?: string;
  busy?: boolean;
  onVerify?: () => void;
}) {
  const ready = digits.every((digit) => digit.length === 1);
  const action = (
    <button type="button" className="af-btn" disabled={!ready || busy} onClick={onVerify}>
      Verify
    </button>
  );
  return (
    <FrontDoorShell
      preview={preview}
      layout="wide"
      phoneTitle="Find my tickets"
      deskTitle="Find my tickets"
      current="tickets"
      showSignIn
      onBack={onBack}
      backHref="/find"
      bar={action}
    >
      <div className="af-split">
        <div>
          <h2 className="af-h2">Check your email</h2>
          <p className="af-sub">We sent a 6-digit code to {email}.</p>
          <OtpBoxes digits={digits} onDigits={onDigits} focusIndex={preview ? 3 : undefined} label="Find tickets code" />
          <p className="af-meta">
            <span>Didn&apos;t get it? Resend in {waitLabel}</span>
            <button type="button" className="af-link" onClick={onChange}>
              Use a different email
            </button>
          </p>
        </div>
        <aside className="af-aside">{action}</aside>
      </div>
    </FrontDoorShell>
  );
}

export function FindTicketsScreen({
  preview = false,
  email,
  tickets,
  onOpen,
  onSave,
  onBack,
}: {
  preview?: boolean;
  email: string;
  tickets: { title: string; meta: string; tone: "ember" | "forest"; href?: string }[];
  onOpen?: () => void;
  onSave?: () => void;
  onBack?: () => void;
}) {
  const first = tickets[0];
  const action = (
    <button type="button" className="af-btn" onClick={onOpen}>
      Open ticket · {first ? first.title.replace("Accra ", "") : "ticket"}
    </button>
  );
  return (
    <FrontDoorShell
      preview={preview}
      layout="wide"
      phoneTitle="Your tickets"
      deskTitle="Your tickets"
      current="tickets"
      showSignIn
      onBack={onBack}
      backHref="/find"
      bar={action}
    >
      <div className="af-split">
        <div>
          <p className="af-found">
            <CheckIcon />
            {tickets.length} tickets found for {email}
          </p>
          {tickets.map((ticket) => (
            <article className="af-ticket" key={ticket.title}>
              <div className={`af-thumb af-${ticket.tone}`} />
              <div>
                <b>{ticket.title}</b>
                <p className="af-sub">{ticket.meta}</p>
              </div>
            </article>
          ))}
          <div className="af-keep">
            <b>Keep them in one place</b>
            <p className="af-sub">Create an account to see these tickets on any phone.</p>
            <button type="button" className="af-btn" onClick={onSave}>
              Save to an account
            </button>
          </div>
        </div>
        <aside className="af-aside">{action}</aside>
      </div>
    </FrontDoorShell>
  );
}

export function FindSameAnswerScreen({
  preview = false,
  onRetry,
  onBack,
}: {
  preview?: boolean;
  onRetry?: () => void;
  onBack?: () => void;
}) {
  return (
    <FrontDoorShell
      preview={preview}
      phoneTitle="Find my tickets"
      deskTitle="Find my tickets"
      current="tickets"
      showSignIn
      onBack={onBack}
      backHref="/find"
    >
      <div className="af-empty">
        <div className="af-round">
          <SearchIcon size={38} />
        </div>
        <h2>
          <span className="af-phone-only">
            If we have tickets, we&apos;ve sent a
            <br />
            code
          </span>
          <span className="af-desk-only">If we have tickets, we&apos;ve sent a code</span>
        </h2>
        <p>
          If this email has tickets with us, a 6-digit code is on its way. Nothing after a few minutes? Check for typos, or
          try the WhatsApp number you used at checkout.
        </p>
        <button type="button" className="af-btn af-ink" onClick={onRetry}>
          Try another email or phone
        </button>
        <Link className="af-btn af-quiet" href="/contact">
          Contact support
        </Link>
      </div>
    </FrontDoorShell>
  );
}

export function FindExpiredScreen({
  preview = false,
  email,
  digits,
  onDigits,
  onResend,
  onChange,
  onBack,
}: {
  preview?: boolean;
  email: string;
  digits: string[];
  onDigits?: (next: string[]) => void;
  onResend?: () => void;
  onChange?: () => void;
  onBack?: () => void;
}) {
  return (
    <FrontDoorShell
      preview={preview}
      phoneTitle="Enter your code"
      deskTitle="Enter your code"
      current="tickets"
      showSignIn
      onBack={onBack}
      backHref="/find"
    >
      <div className="af-fill">
        <p className="af-sub">Sent to {email} · codes last 10 minutes</p>
        <OtpBoxes digits={digits} onDigits={onDigits} bad label="Find tickets code" />
        <p className="af-error" role="alert">
          <AlertIcon />
          <span>This code has expired.</span>
        </p>
        <button type="button" className="af-btn" style={{ marginTop: 16, maxWidth: 360 }} onClick={onResend}>
          Send a new code
        </button>
        <button type="button" className="af-center" onClick={onChange}>
          Use a different email
        </button>
        <HelpLine />
      </div>
    </FrontDoorShell>
  );
}