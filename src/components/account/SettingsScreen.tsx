"use client";

import { useState, useSyncExternalStore } from "react";

import { saveAccountAppearance, saveReminderPrefs } from "@/lib/account/actions";
import type { AccountHrefs } from "@/lib/account/hrefs";
import type { SettingsPerson } from "@/lib/account/model";
import type { Appearance } from "@/lib/ui/appearance";
import { applyAppearance } from "@/lib/ui/appearance";
import { createClient } from "@/lib/supabase/client";

import { AccountBar } from "./AccountShell";
import {
  BlockIcon,
  ChatIcon,
  ChevronIcon,
  CloseIcon,
  FeedbackIcon,
  KeyIcon,
  MailIcon,
  PlusIcon,
  SunIcon,
  GoogleIcon,
} from "./icons";

const APPEARANCES: { id: Appearance; title: string; detail: string }[] = [
  { id: "system", title: "System", detail: "Match this phone (now Light)" },
  { id: "light", title: "Light", detail: "Always light" },
  { id: "dark", title: "Dark", detail: "Always dark" },
];

export function SettingsScreen({
  person,
  hrefs,
  back,
  preview,
  appearanceOpen,
  logoutOpen,
}: {
  person: SettingsPerson;
  hrefs: AccountHrefs;
  back: string;
  preview: boolean;
  appearanceOpen: boolean;
  logoutOpen: boolean;
}) {
  const [appearance, setAppearance] = useState<Appearance>(person.appearance);
  const [sheet, setSheet] = useState(appearanceOpen);
  const [confirm, setConfirm] = useState(logoutOpen);
  const [emailOn, setEmailOn] = useState(person.emailReminders);
  const [whatsappOn, setWhatsappOn] = useState(person.whatsappReminders);
  const [salesOn, setSalesOn] = useState(person.dailySalesEmail);
  const [busy, setBusy] = useState(false);

  const deviceDark = useSyncExternalStore(subscribeScheme, schemeDark, () => false);
  const systemNow = person.systemNow === "device" ? (deviceDark ? "Dark" : "Light") : person.systemNow;
  const systemDetail = `Match this phone (now ${systemNow})`;

  async function choose(next: Appearance) {
    setAppearance(next);
    applyAppearance(next);
    if (preview) return;
    await saveAccountAppearance(next);
  }

  async function toggle(kind: "email" | "whatsapp" | "sales", next: boolean) {
    const email = kind === "email" ? next : emailOn;
    const whatsapp = kind === "whatsapp" ? next : whatsappOn;
    const sales = kind === "sales" ? next : salesOn;
    if (kind === "email") setEmailOn(next);
    if (kind === "whatsapp") setWhatsappOn(next);
    if (kind === "sales") setSalesOn(next);
    if (preview) return;
    const saved = await saveReminderPrefs({ email, whatsapp, dailySales: sales });
    if (!saved.ok) {
      setEmailOn(emailOn);
      setWhatsappOn(whatsappOn);
      setSalesOn(salesOn);
    }
  }

  async function logout() {
    if (preview) {
      window.location.assign("/preview/g1/a11");
      return;
    }
    setBusy(true);
    try {
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        await createClient().auth.signOut();
      }
    } catch {
      /* Leave the account screens either way. */
    }
    window.location.assign("/?loggedOut=1");
  }

  const dialog = sheet || confirm;

  return (
    <>
      <div className={dialog ? "ac-dim" : undefined} inert={dialog ? true : undefined}>
        <AccountBar title="Settings" back={back} />
        <div className="ac-wrap">
          <section className="ac-section">
            <h2>Profile</h2>
            <div className="ac-card">
              <a className="ac-row" href={hrefs.name}>
                <span>Name</span>
                <strong>{person.name}</strong>
                <ChevronIcon />
              </a>
              <a className="ac-row" href={hrefs.email}>
                <span>Email</span>
                <strong>{person.email}</strong>
                <ChevronIcon />
              </a>
              <a className="ac-row" href={hrefs.phone}>
                <span>Phone</span>
                <strong>{person.phone}</strong>
                <ChevronIcon />
              </a>
            </div>
          </section>

          <section className="ac-section">
            <h2>Ways to sign in</h2>
            <div className="ac-card">
              <div className="ac-row">
                <GoogleIcon />
                <span>Google</span>
                {person.googleConnected ? <em className="ac-pill">Connected</em> : <span />}
              </div>
              <div className="ac-row">
                <MailIcon />
                <span>Email code</span>
                <em className="ac-quiet">Always on</em>
              </div>
              <a className="ac-row" href={hrefs.phone}>
                <ChatIcon />
                <span>WhatsApp code</span>
                <strong>{person.whatsappMasked}</strong>
              </a>
              <div className="ac-row">
                <KeyIcon />
                <span>{person.passkeyName ? `Passkey · ${person.passkeyName}` : "Passkey"}</span>
                {person.passkeyOn ? <em className="ac-pill">On</em> : <span />}
              </div>
              <a className="ac-row" href={hrefs.passkey}>
                <PlusIcon />
                <span>Add a passkey</span>
                <ChevronIcon />
              </a>
              <a className="ac-row" href={hrefs.password}>
                <KeyIcon />
                <span>Password</span>
                {person.passwordLabel ? <em className="ac-quiet ac-set">{person.passwordLabel}</em> : <ChevronIcon />}
              </a>
            </div>
          </section>

          <section className="ac-section">
            <h2>Appearance</h2>
            <div className="ac-card">
              <button type="button" className="ac-row" onClick={() => setSheet(true)}>
                <SunIcon />
                <span>Appearance</span>
                <em className="ac-quiet">{appearance === "system" ? "System" : appearance === "light" ? "Light" : "Dark"}</em>
                <ChevronIcon />
              </button>
            </div>
          </section>

          <section className="ac-section">
            <h2>Reminders</h2>
            <div className="ac-card">
              <SwitchRow label="Email reminders" on={emailOn} onChange={(next) => void toggle("email", next)} />
              <SwitchRow label="WhatsApp reminders" on={whatsappOn} onChange={(next) => void toggle("whatsapp", next)} />
            </div>
          </section>

          {person.organiser ? (
            <section className="ac-section">
              <h2>Organiser emails</h2>
              <div className="ac-card">
                <SwitchRow
                  label="Daily sales email"
                  hint="Only on days with sales"
                  on={salesOn}
                  onChange={(next) => void toggle("sales", next)}
                />
              </div>
            </section>
          ) : null}

          <section className="ac-section">
            <h2>Privacy and help</h2>
            <div className="ac-card">
              <a className="ac-row" href={hrefs.blocked}>
                <BlockIcon />
                <span>Blocked organisers</span>
                <em className="ac-quiet">{person.blockedCount}</em>
                <ChevronIcon />
              </a>
              <a className="ac-row" href={hrefs.feedback}>
                <FeedbackIcon />
                <span>Send feedback</span>
                <ChevronIcon />
              </a>
            </div>
          </section>

          <div className="ac-footer-links">
            <button className="ac-logout" type="button" onClick={() => setConfirm(true)}>
              Log out
            </button>
            <a href={hrefs.deleteAccount}>Delete account</a>
          </div>
        </div>
      </div>

      {sheet ? (
        <div className="ac-overlay ac-overlay-sheet">
          <button type="button" className="ac-overlay-scrim" aria-label="Close appearance" onClick={() => setSheet(false)} />
          <div className="ac-sheet" role="dialog" aria-modal="true" aria-labelledby="ac-appearance-title">
            <span className="ac-grab" aria-hidden="true" />
            <div className="ac-sheet-head">
              <div>
                <h2 id="ac-appearance-title">Appearance</h2>
                <p>Saved on this device, and on your account when signed in</p>
              </div>
              <button type="button" className="ac-icon-btn" aria-label="Close" onClick={() => setSheet(false)}>
                <CloseIcon />
              </button>
            </div>
            <div className="ac-choices" role="radiogroup" aria-label="Appearance">
              {APPEARANCES.map((option) => {
                const selected = appearance === option.id;
                const detail = option.id === "system" ? systemDetail : option.detail;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={selected ? "ac-choice is-on" : "ac-choice"}
                    onClick={() => void choose(option.id)}
                  >
                    <span className={selected ? "ac-radio is-on" : "ac-radio"} aria-hidden="true" />
                    <span>
                      <strong>{option.title}</strong>
                      <small>{detail}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {confirm ? (
        <div className="ac-overlay ac-overlay-dialog">
          <button type="button" className="ac-overlay-scrim" aria-label="Close log out" onClick={() => setConfirm(false)} />
          <div className="ac-dialog" role="dialog" aria-modal="true" aria-labelledby="ac-logout-title">
            <h2 id="ac-logout-title">Log out of My Ticket?</h2>
            <p>
              Your tickets stay safe in your account. Tickets saved on this phone stay here and still open offline at the gate,
              even while you&apos;re logged out.
            </p>
            <button type="button" className="ac-btn" disabled={busy} onClick={() => void logout()}>
              Log out
            </button>
            <button type="button" className="ac-btn ac-btn-soft" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function subscribeScheme(onChange: () => void) {
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function schemeDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function SwitchRow({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button type="button" className="ac-row ac-switch-row" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span>
        {label}
        {hint ? <small>{hint}</small> : null}
      </span>
      <span className={on ? "ac-switch is-on" : "ac-switch"} aria-hidden="true" />
    </button>
  );
}
