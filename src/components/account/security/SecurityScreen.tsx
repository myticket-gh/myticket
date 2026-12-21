import { SAMPLE, type SecurityFrameId } from "@/lib/account/security-frames";
import { whatsappDisplayNumber } from "@/lib/whatsapp/link";

import { CodeBoxes } from "./CodeBoxes";
import { BellIcon, ChatIcon, CheckIcon, ClockIcon, HelpIcon, KeyIcon, MailIcon, ShieldIcon, WarnIcon } from "./icons";
import { SettingsBackdrop } from "./SettingsBackdrop";
import { BackButton, Dock, SecurityChrome } from "./Shell";

const supportHref = `https://wa.me/${whatsappDisplayNumber()}`;

function digitsOf(value: string): string[] {
  const chars = value.replace(/\D/g, "").slice(0, 6).split("");
  while (chars.length < 6) chars.push("");
  return chars;
}

export function SecurityScreen({
  frame,
  preview = false,
  signedIn = true,
  notice,
  phoneValue,
  emailValue,
  passwordValue,
  againValue,
  confirmValue,
  code,
  onCode,
  onPhone,
  onEmail,
  onPassword,
  onAgain,
  onConfirm,
  onAction,
  actionDisabled,
}: {
  frame: SecurityFrameId;
  preview?: boolean;
  signedIn?: boolean;
  notice?: string;
  phoneValue?: string;
  emailValue?: string;
  passwordValue?: string;
  againValue?: string;
  confirmValue?: string;
  code?: string[];
  onCode?: (next: string[]) => void;
  onPhone?: (value: string) => void;
  onEmail?: (value: string) => void;
  onPassword?: (value: string) => void;
  onAgain?: (value: string) => void;
  onConfirm?: (value: string) => void;
  onAction?: () => void;
  actionDisabled?: boolean;
}) {
  return (
    <SecurityChrome signedIn={signedIn}>
      <FrameBody
        frame={frame}
        preview={preview}
        notice={notice}
        phoneValue={phoneValue}
        emailValue={emailValue}
        passwordValue={passwordValue}
        againValue={againValue}
        confirmValue={confirmValue}
        code={code}
        onCode={preview ? undefined : onCode}
        onPhone={preview ? undefined : onPhone}
        onEmail={preview ? undefined : onEmail}
        onPassword={preview ? undefined : onPassword}
        onAgain={preview ? undefined : onAgain}
        onConfirm={preview ? undefined : onConfirm}
        onAction={preview ? undefined : onAction}
        actionDisabled={actionDisabled}
      />
    </SecurityChrome>
  );
}

function FrameBody(props: {
  frame: SecurityFrameId;
  preview: boolean;
  notice?: string;
  phoneValue?: string;
  emailValue?: string;
  passwordValue?: string;
  againValue?: string;
  confirmValue?: string;
  code?: string[];
  onCode?: (next: string[]) => void;
  onPhone?: (value: string) => void;
  onEmail?: (value: string) => void;
  onPassword?: (value: string) => void;
  onAgain?: (value: string) => void;
  onConfirm?: (value: string) => void;
  onAction?: () => void;
  actionDisabled?: boolean;
}) {
  const { frame, preview, notice } = props;
  if (frame === "ph4" || frame === "ec3") {
    const changedEmail = frame === "ec3";
    return (
      <SettingsBackdrop
        email={changedEmail ? SAMPLE.newEmail : SAMPLE.email}
        phone={SAMPLE.phone}
        masked={SAMPLE.phoneMasked}
        toast={
          changedEmail
            ? `Email changed to ${SAMPLE.newEmail}. We told your old email too.`
            : `Phone number changed to ${SAMPLE.newPhone}. We told your old number too.`
        }
      />
    );
  }
  if (frame === "sx1e" || frame === "a9r" || frame === "da1") {
    return (
      <>
        <SettingsBackdrop email={SAMPLE.email} phone={SAMPLE.phone} masked={SAMPLE.phoneMasked} />
        {frame === "sx1e" ? <EmailStepUp preview={preview} onCode={props.onCode} code={props.code} onAction={props.onAction} /> : null}
        {frame === "a9r" ? <RemoveDialog onAction={props.onAction} /> : null}
        {frame === "da1" ? (
          <DeleteDialog
            value={props.confirmValue ?? (preview ? "DELETE" : "")}
            onChange={props.onConfirm}
            onAction={props.onAction}
            notice={notice}
          />
        ) : null}
      </>
    );
  }

  return (
    <main className="as-main">
      <FormFrame {...props} />
    </main>
  );
}

function FormFrame(props: {
  frame: SecurityFrameId;
  preview: boolean;
  phoneValue?: string;
  emailValue?: string;
  passwordValue?: string;
  againValue?: string;
  code?: string[];
  onCode?: (next: string[]) => void;
  onPhone?: (value: string) => void;
  onEmail?: (value: string) => void;
  onPassword?: (value: string) => void;
  onAgain?: (value: string) => void;
  onAction?: () => void;
  actionDisabled?: boolean;
  notice?: string;
}) {
  const { frame } = props;
  const bar = frame === "sx1p" ? "Confirm it's you" : frame === "ec4" ? "" : "Account";
  const action = actionFor(frame, props.actionDisabled);
  return (
    <>
      <div className="as-bar">
        <BackButton href={frame === "ec4" ? "/auth/sign-in" : "/account/settings"} />
        {bar ? <h1>{bar}</h1> : <span />}
        <span />
      </div>
      <div className="as-split">
        <div className="as-body">
          <FormCopy {...props} />
        </div>
        <aside className="as-action">
          <ActionButton {...action} onClick={props.onAction} />
          {frame === "ec4" ? (
            <a className="as-btn as-soft" href={supportHref}>
              Chat with support on WhatsApp
            </a>
          ) : null}
        </aside>
      </div>
      <Dock
        label={action.label}
        disabled={action.disabled}
        danger={action.danger}
        onClick={props.onAction}
        href={frame === "ec4" ? "/auth/sign-in" : undefined}
        secondary={frame === "ec4" ? { label: "Chat with support on WhatsApp", href: supportHref } : undefined}
      />
    </>
  );
}

function actionFor(frame: SecurityFrameId, disabled?: boolean): { label: string; disabled?: boolean; danger?: boolean } {
  switch (frame) {
    case "ph1":
      return { label: "Send WhatsApp code" };
    case "ph2":
      return { label: "Continue", disabled: true };
    case "ph2e":
    case "ph3e":
      return { label: "Try again" };
    case "ph3":
      return { label: "Change number" };
    case "ec1":
    case "ec1e":
      return { label: "Send code", disabled };
    case "ec2":
      return { label: "Change email", disabled: true };
    case "ec2e":
      return { label: "Change email" };
    case "ec4":
      return { label: "Sign in" };
    case "sx1p":
    case "sx1e":
      return { label: "Confirm", disabled };
    case "pwd1":
      return { label: "Save password", disabled: disabled ?? true };
    case "ph4":
    case "ec3":
    case "a9r":
    case "da1":
      return { label: "Continue" };
    default: {
      const uncovered: never = frame;
      return uncovered;
    }
  }
}

function ActionButton({
  label,
  disabled,
  danger,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={danger ? "as-btn as-danger" : "as-btn"} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

function FormCopy(props: {
  frame: SecurityFrameId;
  preview: boolean;
  phoneValue?: string;
  emailValue?: string;
  passwordValue?: string;
  againValue?: string;
  code?: string[];
  onCode?: (next: string[]) => void;
  onPhone?: (value: string) => void;
  onEmail?: (value: string) => void;
  onPassword?: (value: string) => void;
  onAgain?: (value: string) => void;
  notice?: string;
}) {
  const { frame } = props;
  if (frame === "ph1") {
    return (
      <>
        <h2>Change your phone number</h2>
        <p className="as-lede">
          Now {SAMPLE.phone}. Your tickets, WhatsApp chat and Find my tickets move to the new number.
        </p>
        <label className="as-label" htmlFor="as-phone">
          New number
        </label>
        <input
          id="as-phone"
          className="as-field"
          inputMode="tel"
          autoComplete="tel"
          value={props.phoneValue ?? SAMPLE.newPhone}
          onChange={(event) => props.onPhone?.(event.target.value)}
          readOnly={!props.onPhone}
        />
        <div className="as-notes">
          <p className="as-note">
            <ChatIcon /> We send a code to the new number on WhatsApp.
          </p>
          <p className="as-note">
            <MailIcon /> Then a code to {SAMPLE.email}, to be sure it is you.
          </p>
        </div>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "ph2" || frame === "ph2e") {
    const bad = frame === "ph2e";
    return (
      <>
        <p className="as-kicker">Step 1 of 2</p>
        <h2>Enter the WhatsApp code</h2>
        <p className="as-lede">Sent to {SAMPLE.newPhone}. Codes last 10 minutes.</p>
        <CodeBoxes
          label="WhatsApp code"
          bad={bad}
          digits={props.code ?? digitsOf(bad ? "482911" : "4829")}
          onChange={props.onCode}
        />
        {bad ? (
          <p className="as-error" role="alert">
            <WarnIcon /> That code isn&apos;t right. Check it and try again. 4 tries left.
          </p>
        ) : (
          <p className="as-hint">Paste the whole code, or let your phone or browser fill it in.</p>
        )}
        <p className="as-quiet">
          {bad ? <button type="button" className="as-text-btn">Send a new code</button> : <strong>Send a new code in 0:42</strong>}
        </p>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "ph3" || frame === "ph3e") {
    const bad = frame === "ph3e";
    return (
      <>
        <p className="as-kicker">Step 2 of 2</p>
        <h2>Check your email</h2>
        <p className="as-lede">We sent a code to {SAMPLE.email}.</p>
        <CodeBoxes
          label="Email code"
          bad={bad}
          digits={props.code ?? digitsOf(bad ? "731960" : "731906")}
          onChange={props.onCode}
        />
        {bad ? (
          <p className="as-error" role="alert">
            <WarnIcon /> That code isn&apos;t right. Check it and try again. 4 tries left.
          </p>
        ) : null}
        <p className="as-quiet">
          <button type="button" className="as-text-btn">
            Send a new code
          </button>
        </p>
        {bad ? null : (
          <p className="as-fine">No access to that email? Contact support. We never change a number on a phone call.</p>
        )}
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "ec1" || frame === "ec1e") {
    const bad = frame === "ec1e";
    return (
      <>
        <h2>Change your email</h2>
        <p className="as-lede">Now {SAMPLE.email}. Tickets, receipts and sign-in codes will go to the new email.</p>
        <label className="as-label" htmlFor="as-email">
          New email
        </label>
        <input
          id="as-email"
          className={bad ? "as-field as-bad" : "as-field"}
          type="email"
          autoComplete="email"
          value={props.emailValue ?? (bad ? SAMPLE.takenEmail : SAMPLE.newEmail)}
          onChange={(event) => props.onEmail?.(event.target.value)}
          readOnly={!props.onEmail}
          aria-invalid={bad}
        />
        {bad ? (
          <p className="as-error" role="alert">
            <WarnIcon /> This email is already used by another My Ticket account. Use a different email, or sign in to that account.
          </p>
        ) : null}
        <div className="as-notes">
          <p className="as-note">
            <MailIcon /> We send a 6-digit code to the new email to check it is yours.
          </p>
          <p className="as-note">
            <ShieldIcon /> We also tell {SAMPLE.email}, with a link to undo the change.
          </p>
        </div>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "ec2" || frame === "ec2e") {
    const bad = frame === "ec2e";
    return (
      <>
        <h2>Check your new email</h2>
        <p className="as-lede">
          We sent a 6-digit code to <strong>{SAMPLE.newEmail}</strong> · <span className="as-inline-action">Change</span>
        </p>
        <CodeBoxes
          label="Email code"
          bad={bad}
          digits={props.code ?? digitsOf(bad ? "518277" : "5182")}
          onChange={props.onCode}
        />
        {bad ? (
          <p className="as-error" role="alert">
            <WarnIcon /> That code isn&apos;t right or has expired. 2 tries left.
          </p>
        ) : null}
        <div className="as-meta">
          <span>Code expires in 10 minutes</span>
          {bad ? (
            <button type="button" className="as-text-btn">
              Send a new code
            </button>
          ) : (
            <span>Resend in 0:42</span>
          )}
        </div>
        <p className="as-hint">Type or paste the whole code. Your phone or browser may fill it in.</p>
        <p className="as-fine">Can&apos;t find it? Check Spam or Promotions.</p>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "ec4") {
    return (
      <>
        <div className="as-secure-mark" aria-hidden="true">
          <ShieldIcon />
        </div>
        <h2>Account secured</h2>
        <p className="as-lede">
          We put back <strong>{SAMPLE.email}</strong> and removed the new email.
        </p>
        <div className="as-checks">
          <p>
            <CheckIcon /> Signed out on every device, including the one that made the change.
          </p>
          <p>
            <ClockIcon /> If you sell tickets, payouts are paused for 24 hours.
          </p>
          <p>
            <KeyIcon /> Sign in again with Google or an email code. If you added a passkey you did not make, remove it in Settings.
          </p>
        </div>
        <p className="as-help as-desk-only">
          <HelpIcon />
          <span>
            Need help? <a href="/help">Help centre</a>
          </span>
        </p>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "sx1p") {
    return (
      <>
        <p className="as-lede">
          To add a passkey, set a password or remove a way to sign in, enter the code we sent to <strong>{SAMPLE.email}</strong>.
        </p>
        <CodeBoxes label="Confirm code" digits={props.code ?? digitsOf("73")} onChange={props.onCode} />
        <p className="as-hint">
          Not asked if you signed in with Google, an email code or a passkey less than 10 minutes ago. Works for 10 minutes, for this change only · Resend in 0:51
        </p>
        <div className="as-links">
          <button type="button">Send by WhatsApp instead</button>
        </div>
        <p className="as-note">
          <BellIcon /> We&apos;ll email you and message your WhatsApp when it&apos;s added. If it wasn&apos;t you, you can lock your account from that message.
        </p>
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  if (frame === "pwd1") {
    const value = props.passwordValue ?? (props.preview ? "secret" : "");
    const showError = value.length > 0 && value.length < 10;
    return (
      <>
        <h2>Set a password</h2>
        <p className="as-lede">
          Optional. You can still sign in with Google, an email or WhatsApp code, or a passkey if you have added one.
        </p>
        <label className="as-label" htmlFor="as-password">
          New password
        </label>
        <input
          id="as-password"
          className={showError ? "as-field as-bad" : "as-field"}
          type="password"
          autoComplete="new-password"
          value={value}
          onChange={(event) => props.onPassword?.(event.target.value)}
          readOnly={!props.onPassword}
          aria-invalid={showError}
        />
        {showError ? (
          <p className="as-error" role="alert">
            <WarnIcon /> Use at least 10 characters.
          </p>
        ) : null}
        <label className="as-label" htmlFor="as-password-again">
          Type it again
        </label>
        <input
          id="as-password-again"
          className="as-field"
          type="password"
          autoComplete="new-password"
          value={props.againValue ?? ""}
          onChange={(event) => props.onAgain?.(event.target.value)}
          readOnly={!props.onAgain}
        />
        {props.notice ? <p className="as-live-note">{props.notice}</p> : null}
      </>
    );
  }
  return null;
}

function EmailStepUp({
  preview,
  code,
  onCode,
  onAction,
}: {
  preview: boolean;
  code?: string[];
  onCode?: (next: string[]) => void;
  onAction?: () => void;
}) {
  return (
    <div className="as-scrim">
      <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-sx1e-title">
        <div className="as-grab" />
        <div className="as-dialog-head">
          <h2 id="as-sx1e-title">Confirm it&apos;s you</h2>
          <button type="button" className="as-back as-close" aria-label="Close">
            ×
          </button>
        </div>
        <p className="as-lede">Needed for payout, email, cancel or refund, account delete and team changes</p>
        <p className="as-lede">
          To change your email, enter the code we sent to your current email <strong>{SAMPLE.email}</strong>.
        </p>
        <CodeBoxes label="Email code" digits={code ?? digitsOf("26")} onChange={onCode} />
        <div className="as-meta">
          <span>Works for 10 minutes, for this change only</span>
          <span>Resend in 0:51</span>
        </div>
        <p className="as-hint">Type or paste the whole code. Your phone or browser may fill it in.</p>
        <div className="as-links">
          <button type="button">Send by WhatsApp instead</button>
          {preview ? (
            <button type="button">
              <KeyIcon /> Use a passkey
            </button>
          ) : null}
        </div>
        <p className="as-fine">
          WhatsApp goes to {SAMPLE.phoneMasked}. A passkey uses your device&apos;s fingerprint, face or PIN, or your phone. Shown only when this device can use one.
        </p>
        <div style={{ marginTop: 16 }}>
          <ActionButton label="Confirm" onClick={onAction} />
        </div>
      </div>
    </div>
  );
}

function RemoveDialog({ onAction }: { onAction?: () => void }) {
  return (
    <div className="as-scrim">
      <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-a9r-title">
        <div className="as-grab" />
        <div className="as-dialog-head">
          <h2 id="as-a9r-title">Remove Google sign-in?</h2>
          <button type="button" className="as-back as-close" aria-label="Close">
            ×
          </button>
        </div>
        <p className="as-kicker">Ways to sign in</p>
        <div className="as-notes">
          <p className="as-note">
            <MailIcon /> You&apos;ll still sign in with an email code. The email code can&apos;t be removed.
          </p>
          <p className="as-note">
            <ShieldIcon /> We&apos;ll ask you to confirm it&apos;s you first, then email you and message your WhatsApp when it&apos;s removed.
          </p>
        </div>
        <div style={{ marginTop: 18 }}>
          <ActionButton label="Remove Google" danger onClick={onAction} />
          <button type="button" className="as-btn as-soft">
            Keep it
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteDialog({
  value,
  onChange,
  onAction,
  notice,
}: {
  value: string;
  onChange?: (value: string) => void;
  onAction?: () => void;
  notice?: string;
}) {
  return (
    <div className="as-scrim as-center">
      <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-da1-title">
        <h2 id="as-da1-title">Delete your account?</h2>
        <p className="as-lede">
          We delete your profile and personal data. You have <strong>1 upcoming ticket</strong>. It stops working when you delete, so transfer it to a friend first.
        </p>
        <p className="as-lede">Payment records are kept for 6 years, as tax law requires.</p>
        <label className="as-label" htmlFor="as-delete">
          Type DELETE to confirm
        </label>
        <input
          id="as-delete"
          className="as-field"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          readOnly={!onChange}
          autoComplete="off"
        />
        {notice ? <p className="as-live-note">{notice}</p> : null}
        <div style={{ marginTop: 16 }}>
          <ActionButton label="Delete account" danger onClick={onAction} />
          <a className="as-btn as-soft" href="/account/settings">
            Cancel
          </a>
        </div>
      </div>
    </div>
  );
}

export function SecurityPreview({ id }: { id: SecurityFrameId }) {
  return <SecurityScreen frame={id} preview signedIn />;
}
