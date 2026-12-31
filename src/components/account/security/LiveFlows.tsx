"use client";

import "@/styles/gate-wave5d.css";

import { useEffect, useState } from "react";

import { formatGhanaPhone } from "@/lib/auth/profile";
import {
  type AccountWhoami,
  accountWhoami,
  deleteThisAccount,
  googleSignInStatus,
  saveAccountPassword,
  startEmailChange,
  startPhoneChange,
  startStepUp,
  type SecurityCall,
  type StepAction,
  undoEmailChange,
  unlinkGoogleSignIn,
  verifyEmailChange,
  verifyPhoneEmail,
  verifyPhoneWhatsapp,
  verifyStepUp,
} from "@/lib/account/security-actions";
import { explainSecurityError } from "@/lib/account/security-copy";

import { CodeBoxes } from "./CodeBoxes";
import { BackButton, SecurityChrome } from "./Shell";

const EMPTY = ["", "", "", "", "", ""];

function codeOf(digits: string[]) {
  return digits.join("");
}

function NeedSignIn({ unconfigured = false, returnTo }: { unconfigured?: boolean; returnTo?: string }) {
  const signInHref = returnTo ? `/auth/sign-in?returnTo=${encodeURIComponent(returnTo)}` : "/auth/sign-in";
  return (
    <SecurityChrome signedIn={false}>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href={signInHref} />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          <h2>Sign in to continue</h2>
          <p className="as-lede">
            {unconfigured
              ? "Account changes are not configured in this environment."
              : "This page uses the signed-in account. It does not show anyone else's details."}
          </p>
          <a className="as-btn" href={signInHref}>
            Sign in
          </a>
        </div>
      </main>
    </SecurityChrome>
  );
}

function Note({ title, body }: { title: string; body: string }) {
  const loading = body.startsWith("Loading");
  return (
    <SecurityChrome signedIn>
      <main className="as-main" aria-busy={loading || undefined}>
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          <h2>{title}</h2>
          {loading ? (
            <div role="status" aria-live="polite">
              <span className="w5d-sr">{body}</span>
              <div className="w5d-skel-stack" aria-hidden="true">
                <div className="w5d-skel" style={{ minHeight: 18, width: "72%" }} />
                <div className="w5d-skel" style={{ minHeight: 56 }} />
                <div className="w5d-skel" style={{ minHeight: 56 }} />
              </div>
            </div>
          ) : (
            <p className="as-lede">{body}</p>
          )}
        </div>
      </main>
    </SecurityChrome>
  );
}

function Alert({ error, tries, message }: { error: string; tries?: number; message?: string }) {
  return (
    <p className="as-error" role="alert">
      {message || explainSecurityError(error, tries)}
    </p>
  );
}

export function PhoneFlow() {
  const [who, setWho] = useState<Awaited<ReturnType<typeof accountWhoami>> | null>(null);
  const [step, setStep] = useState<"phone" | "whatsapp" | "email" | "done">("phone");
  const [phone, setPhone] = useState("");
  const [digits, setDigits] = useState(EMPTY);
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void accountWhoami().then(setWho).catch(() => setWho({ signedIn: false }));
  }, []);

  if (!who) return <Note title="Account" body="Loading your account." />;
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} />;

  async function sendPhone() {
    setBusy(true);
    setFail(null);
    const result = await startPhoneChange(phone);
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDigits(EMPTY);
    setStep("whatsapp");
  }

  async function checkWhatsapp() {
    setBusy(true);
    setFail(null);
    const result = await verifyPhoneWhatsapp(codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDigits(EMPTY);
    setStep("email");
  }

  async function checkEmail() {
    setBusy(true);
    setFail(null);
    const result = await verifyPhoneEmail(codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setStep("done");
  }

  const current = who.phone ? formatGhanaPhone(who.phone) : "your current number";
  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {step === "phone" ? (
            <>
              <h2>Change your phone number</h2>
              <p className="as-lede">Now {current}. Your tickets and Find my tickets move to the new number when the codes match.</p>
              <label className="as-label" htmlFor="as-live-phone">
                New number
              </label>
              <input id="as-live-phone" className="as-field" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
              <p className="as-note">A WhatsApp code is queued for the new number. Nothing is delivered from this page.</p>
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy} onClick={() => void sendPhone()}>
                Send WhatsApp code
              </button>
            </>
          ) : null}
          {step === "whatsapp" ? (
            <>
              <p className="as-kicker">Step 1 of 2</p>
              <h2>Enter the WhatsApp code</h2>
              <p className="as-lede">A code is queued for the new number. It has not been delivered yet. Codes last 10 minutes.</p>
              <CodeBoxes label="WhatsApp code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void checkWhatsapp()}>
                Continue
              </button>
            </>
          ) : null}
          {step === "email" ? (
            <>
              <p className="as-kicker">Step 2 of 2</p>
              <h2>Check your email</h2>
              <p className="as-lede">A code is queued for {who.email || "your email"}. It has not been delivered yet.</p>
              <CodeBoxes label="Email code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void checkEmail()}>
                Change number
              </button>
            </>
          ) : null}
          {step === "done" ? (
            <>
              <h2>Phone number changed</h2>
              <p className="as-lede">The number on this account is updated. A notice is queued for the previous number. It has not been delivered yet.</p>
            </>
          ) : null}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function EmailFlow() {
  const [who, setWho] = useState<Awaited<ReturnType<typeof accountWhoami>> | null>(null);
  const [step, setStep] = useState<"confirm" | "email" | "code" | "done">("confirm");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(EMPTY);
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void accountWhoami().then(async (next) => {
      setWho(next);
      if (next.signedIn) await startStepUp("change_email");
    }).catch(() => setWho({ signedIn: false }));
  }, []);

  if (!who) return <Note title="Account" body="Loading your account." />;
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} />;

  async function confirm() {
    setBusy(true);
    setFail(null);
    const result = await verifyStepUp("change_email", codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDigits(EMPTY);
    setStep("email");
  }

  async function send() {
    setBusy(true);
    setFail(null);
    const result = await startEmailChange(email);
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDigits(EMPTY);
    setStep("code");
  }

  async function finish() {
    setBusy(true);
    setFail(null);
    const result = await verifyEmailChange(codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setStep("done");
  }

  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {step === "confirm" ? (
            <>
              <h2>Confirm it&apos;s you</h2>
              <p className="as-lede">
                A code is queued for {who.email || "your current email"}. It has not been delivered yet. Passkeys are not offered here.
              </p>
              <CodeBoxes label="Email code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void confirm()}>
                Confirm
              </button>
            </>
          ) : null}
          {step === "email" ? (
            <>
              <h2>Change your email</h2>
              <p className="as-lede">Now {who.email}. A code is queued for the new email when you continue. Nothing is delivered from this page.</p>
              <label className="as-label" htmlFor="as-live-email">
                New email
              </label>
              <input
                id="as-live-email"
                className={fail?.error === "email_taken" ? "as-field as-bad" : "as-field"}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy} onClick={() => void send()}>
                Send code
              </button>
            </>
          ) : null}
          {step === "code" ? (
            <>
              <h2>Check your new email</h2>
              <p className="as-lede">A 6-digit code is queued for {email}. It has not been delivered yet.</p>
              <CodeBoxes label="Email code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void finish()}>
                Change email
              </button>
            </>
          ) : null}
          {step === "done" ? (
            <>
              <h2>Email changed</h2>
              <p className="as-lede">The email on this account is updated. An undo notice is queued for the previous email. It has not been delivered yet.</p>
            </>
          ) : null}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function ConfirmFlow({ action }: { action: StepAction }) {
  const [who, setWho] = useState<Awaited<ReturnType<typeof accountWhoami>> | null>(null);
  const [digits, setDigits] = useState(EMPTY);
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void accountWhoami().then(async (next) => {
      setWho(next);
      if (next.signedIn) await startStepUp(action);
    }).catch(() => setWho({ signedIn: false }));
  }, [action]);

  if (!who) return <Note title="Confirm it's you" body="Loading your account." />;
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} />;

  async function confirm() {
    setBusy(true);
    setFail(null);
    const result = await verifyStepUp(action, codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDone(true);
  }

  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Confirm it&apos;s you</h1>
          <span />
        </div>
        <div className="as-body">
          {done ? (
            <p className="as-lede">
              {action === "add_passkey"
                ? "The code is confirmed. Passkeys are not available yet, so no passkey was added."
                : "Confirmed for 10 minutes, for this change only. A recent Google sign-in does not skip this."}
            </p>
          ) : (
            <>
              <p className="as-lede">
                A code is queued for {who.email || "your email"}. It has not been delivered yet. It works for 10 minutes and for this change only.
              </p>
              <CodeBoxes label="Confirm code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void confirm()}>
                Confirm
              </button>
            </>
          )}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function PasswordFlow({ initialWho }: { initialWho?: AccountWhoami }) {
  const [who, setWho] = useState<AccountWhoami | null>(initialWho ?? null);
  const [ready, setReady] = useState(false);
  const [digits, setDigits] = useState(EMPTY);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      let current = initialWho;
      if (!current) {
        try {
          current = await accountWhoami();
        } catch {
          current = { signedIn: false, transientError: true };
        }
        if (cancelled) return;
        setWho(current);
      }
      if (!current.signedIn) return;
      try {
        const step = await startStepUp("set_password");
        if (!cancelled && !step.ok) {
          setFail(step);
        }
      } catch {
        if (!cancelled) setFail({ ok: false, error: "save" });
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [initialWho]);

  if (!who) return <Note title="Account" body="Loading your account." />;
  if (!who.signedIn && who.transientError) {
    return <Note title="Account" body="We couldn't check your session right now. Reload the page to try again." />;
  }
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} returnTo="/account/password" />;

  async function confirm() {
    setBusy(true);
    const result = await verifyStepUp("set_password", codeOf(digits));
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setFail(null);
    setReady(true);
  }

  async function save() {
    setBusy(true);
    const result = await saveAccountPassword(password, again);
    setBusy(false);
    if (!result.ok) {
      setFail(result);
      return;
    }
    setSaved(true);
  }

  const short = password.length > 0 && password.length < 10;
  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {saved ? <p className="as-lede">Password saved. You can still sign in with Google, an email or WhatsApp code.</p> : null}
          {!saved && !ready ? (
            <>
              <h2>Confirm it&apos;s you</h2>
              <p className="as-lede">A code is queued for {who.email || "your email"}. It has not been delivered yet.</p>
              <CodeBoxes label="Confirm code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void confirm()}>
                Confirm
              </button>
            </>
          ) : null}
          {!saved && ready ? (
            <>
              <h2>Set a password</h2>
              <p className="as-lede">Optional. Password sign-in is not offered until this password is saved.</p>
              <label className="as-label" htmlFor="as-live-password">
                New password
              </label>
              <input
                id="as-live-password"
                className={short ? "as-field as-bad" : "as-field"}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {short ? <p className="as-error">Use at least 10 characters.</p> : null}
              <label className="as-label" htmlFor="as-live-again">
                Type it again
              </label>
              <input
                id="as-live-again"
                className="as-field"
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(event) => setAgain(event.target.value)}
              />
              {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
              <button type="button" className="as-btn" disabled={busy || password.length < 10 || password !== again} onClick={() => void save()}>
                Save password
              </button>
            </>
          ) : null}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function DeleteFlow({ initialWho }: { initialWho?: AccountWhoami }) {
  const [who, setWho] = useState<AccountWhoami | null>(initialWho ?? null);
  const [confirm, setConfirm] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [digits, setDigits] = useState(EMPTY);
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialWho) return;
    void accountWhoami().then(setWho).catch(() => setWho({ signedIn: false }));
  }, [initialWho]);

  if (!who) return <Note title="Account" body="Loading your account." />;
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} />;

  async function remove() {
    setBusy(true);
    setFail(null);
    try {
      const result = await deleteThisAccount(confirm);
      setBusy(false);
      if (!result.ok && result.error === "step_up_required") {
        const step = await startStepUp("delete_account");
        if (!step.ok) {
          setFail(step);
          return;
        }
        setNeedCode(true);
        return;
      }
      if (!result.ok) {
        setFail(result);
        return;
      }
      setGone(true);
    } catch {
      setBusy(false);
      setFail({ ok: false, error: "save" });
    }
  }

  async function confirmCode() {
    setBusy(true);
    setFail(null);
    try {
      const verified = await verifyStepUp("delete_account", codeOf(digits));
      setBusy(false);
      if (!verified.ok) {
        setFail(verified);
        return;
      }
      setNeedCode(false);
      await remove();
    } catch {
      setBusy(false);
      setFail({ ok: false, error: "save" });
    }
  }

  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {gone ? (
            <p className="as-lede">This account is deleted. Profile details are cleared. Payment records stay. You are signed out on this device once the session ends.</p>
          ) : (
            <>
              <h2>Delete your account?</h2>
              <p className="as-lede">
                We delete your profile and personal data. Upcoming tickets stop working. Payment records are kept for 6 years, as tax law requires. You will also need to confirm it&apos;s you with a code.
              </p>
              {needCode ? (
                <>
                  <p className="as-lede">A confirm code is queued for {who.email || "your email"}. It has not been delivered yet.</p>
                  <CodeBoxes label="Confirm code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
                  {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
                  <button type="button" className="as-btn as-danger" disabled={busy || codeOf(digits).length < 6} onClick={() => void confirmCode()}>
                    Confirm
                  </button>
                </>
              ) : (
                <>
                  <label className="as-label" htmlFor="as-live-delete">
                    Type DELETE to confirm
                  </label>
                  <input id="as-live-delete" className="as-field" value={confirm} autoComplete="off" onChange={(event) => setConfirm(event.target.value)} />
                  {fail ? <Alert error={fail.error} tries={fail.triesLeft} message={fail.message} /> : null}
                  <button type="button" className="as-btn as-danger" disabled={busy || confirm !== "DELETE"} onClick={() => void remove()}>
                    Delete account
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function RemoveFlow() {
  const [who, setWho] = useState<Awaited<ReturnType<typeof accountWhoami>> | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [needCode, setNeedCode] = useState(false);
  const [digits, setDigits] = useState(EMPTY);
  const [fail, setFail] = useState<Extract<SecurityCall, { ok: false }> | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void accountWhoami().then(async (next) => {
      setWho(next);
      if (!next.signedIn) return;
      const status = await googleSignInStatus();
      setConnected(status.ok ? Boolean(status.connected) : false);
      if (!status.ok) setFail(status);
    });
  }, []);

  if (!who) return <Note title="Account" body="Loading your account." />;
  if (!who.signedIn) return <NeedSignIn unconfigured={who.unconfigured} />;

  async function remove() {
    setBusy(true);
    setFail(null);
    const result = await unlinkGoogleSignIn();
    setBusy(false);
    if (!result.ok && result.error === "step_up_required") {
      await startStepUp("remove_sign_in");
      setNeedCode(true);
      return;
    }
    if (!result.ok) {
      setFail(result);
      return;
    }
    setDone(true);
  }

  async function confirm() {
    setBusy(true);
    const verified = await verifyStepUp("remove_sign_in", codeOf(digits));
    setBusy(false);
    if (!verified.ok) {
      setFail(verified);
      return;
    }
    setNeedCode(false);
    await remove();
  }

  return (
    <SecurityChrome signedIn>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/account/settings" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {done ? <p className="as-lede">Google sign-in was removed. A notice is queued. It has not been delivered yet. Email codes stay on.</p> : null}
          {!done && connected === false ? <p className="as-lede">Google sign-in is not on this account.</p> : null}
          {!done && connected ? (
            <>
              <h2>Remove Google sign-in?</h2>
              <p className="as-lede">Email codes stay on. Confirm it&apos;s you first. A notice is queued after removal and is not delivered from this page.</p>
              {needCode ? (
                <>
                  <CodeBoxes label="Confirm code" digits={digits} bad={fail?.error === "bad_code"} onChange={setDigits} />
                  {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
                  <button type="button" className="as-btn" disabled={busy || codeOf(digits).length < 6} onClick={() => void confirm()}>
                    Confirm
                  </button>
                </>
              ) : (
                <>
                  {fail ? <Alert error={fail.error} tries={fail.triesLeft} /> : null}
                  <button type="button" className="as-btn as-danger" disabled={busy} onClick={() => void remove()}>
                    Remove Google
                  </button>
                </>
              )}
            </>
          ) : null}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function UndoFlow({ token }: { token: string }) {
  const [result, setResult] = useState<SecurityCall | null>(null);

  useEffect(() => {
    void undoEmailChange(token).then(setResult);
  }, [token]);

  const email = result?.ok ? result.email : "";
  return (
    <SecurityChrome signedIn={false}>
      <main className="as-main">
        <div className="as-bar">
          <BackButton href="/auth/sign-in" />
          <h1>Account</h1>
          <span />
        </div>
        <div className="as-body">
          {!result ? <p className="as-lede">Checking this link.</p> : null}
          {result && !result.ok ? <Alert error={result.error} /> : null}
          {result?.ok ? (
            <>
              <h2>Account secured</h2>
              <p className="as-lede">
                {email ? `${email} is the email on this account again.` : "The previous email is restored."} Every session was signed out.
                {result.payoutsPaused ? " Payouts are paused for 24 hours because this account sells tickets." : ""}
              </p>
              <a className="as-btn" href="/auth/sign-in">
                Sign in
              </a>
            </>
          ) : null}
        </div>
      </main>
    </SecurityChrome>
  );
}

export function ChangedNote({ kind }: { kind: "phone" | "email" }) {
  const body =
    kind === "phone"
      ? "If you just finished a phone change, the number is updated and a notice is queued for the previous number. This page does not show another person's settings."
      : "If you just finished an email change, the email is updated and an undo notice is queued for the previous email. This page does not show another person's settings.";
  return <Note title={kind === "phone" ? "Phone number" : "Email"} body={body} />;
}
