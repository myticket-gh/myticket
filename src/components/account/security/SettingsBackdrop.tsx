import { SAMPLE } from "@/lib/account/security-frames";

import { BackButton } from "./Shell";
import { BellIcon, ChatIcon, ChevronRight, GoogleMark, KeyIcon, MailIcon, SunIcon } from "./icons";

export function SettingsBackdrop({
  email,
  phone,
  masked,
  toast,
}: {
  email: string;
  phone: string;
  masked: string;
  toast?: string;
}) {
  return (
    <main className="as-main">
      <div className="as-bar">
        <BackButton href="/account/settings" />
        <h1>Settings</h1>
        <span />
      </div>
      <div className="as-settings">
        <p className="as-section">Profile</p>
        <div className="as-card">
          <div className="as-row">
            Name
            <span className="as-row-end">
              <span>{SAMPLE.name}</span>
              <ChevronRight />
            </span>
          </div>
          <div className="as-row">
            Email
            <span className="as-row-end">
              <span>{email}</span>
              <ChevronRight />
            </span>
          </div>
          <div className="as-row">
            Phone
            <span className="as-row-end">
              <span>{phone}</span>
              <ChevronRight />
            </span>
          </div>
        </div>
        <p className="as-section">Ways to sign in</p>
        <div className="as-card">
          <div className="as-row">
            <i>
              <GoogleMark /> Google
            </i>
            <span className="as-pill">Connected</span>
          </div>
          <div className="as-row">
            <i>
              <MailIcon /> Email code
            </i>
            <span>Always on</span>
          </div>
          <div className="as-row">
            <i>
              <ChatIcon /> WhatsApp code
            </i>
            <span>{masked}</span>
          </div>
          <div className="as-row">
            <i>
              <KeyIcon /> Passkey · Ama&apos;s iPhone
            </i>
            <span className="as-pill">On</span>
          </div>
          <div className="as-row">
            <i>
              <KeyIcon /> Password
            </i>
            <span className="as-row-action">Set one</span>
          </div>
        </div>
        <p className="as-section">Appearance</p>
        <div className="as-card">
          <div className="as-row">
            <i>
              <SunIcon /> Appearance
            </i>
            <span className="as-row-end">
              <span>System</span>
              <ChevronRight />
            </span>
          </div>
        </div>
        <p className="as-section">Reminders</p>
        <div className="as-card as-reminders">
          {toast ? (
            <p className="as-toast" role="status">
              <span aria-hidden="true">✓</span>
              {toast}
            </p>
          ) : null}
          <div className="as-row">
            Email reminders
            <button type="button" className="as-switch" role="switch" aria-checked="true" aria-label="Email reminders" disabled />
          </div>
          <div className="as-row">
            WhatsApp reminders
            <button type="button" className="as-switch" role="switch" aria-checked="true" aria-label="WhatsApp reminders" disabled />
          </div>
        </div>
        <p className="as-section">Organiser emails</p>
        <div className="as-card">
          <div className="as-row">
            <i>
              Daily sales email
              <span className="as-sub">Only on days with sales</span>
            </i>
            <button type="button" className="as-switch" role="switch" aria-checked="true" aria-label="Daily sales email" disabled />
          </div>
        </div>
        <p className="as-section">Privacy and help</p>
        <div className="as-card">
          <div className="as-row">
            <i>
              <BellIcon /> Blocked organisers
            </i>
            <span className="as-row-end">
              <span>0</span>
              <ChevronRight />
            </span>
          </div>
          <div className="as-row">
            <i>
              <ChatIcon /> Send feedback
            </i>
            <ChevronRight />
          </div>
        </div>
        <div className="as-foot-links">
          <button type="button">Log out</button>
          <button type="button">Delete account</button>
        </div>
      </div>
    </main>
  );
}
