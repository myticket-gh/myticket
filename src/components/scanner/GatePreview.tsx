import type { ReactNode } from "react";

import type { GateFrameId } from "@/lib/scanner/frames";
import "@/styles/gate-frames.css";

const KEYS = ["2", "3", "4", "5", "6", "7", "8", "9", "A", "C", "D", "E", "F", "H", "J", "K", "M", "N", "P", "Q", "R", "T", "X", "Y"];

function StatusBar({ tone }: { tone: "light" | "dark" }) {
  return (
    <div className={tone === "light" ? "gf-status gf-status-light" : "gf-status"} aria-hidden="true">
      <span>9:41</span>
      <span className="gf-status-icons">
        <svg viewBox="0 0 18 12" width="18" height="12">
          <rect x="0" y="7" width="3" height="5" rx="0.6" />
          <rect x="4.5" y="5" width="3" height="7" rx="0.6" />
          <rect x="9" y="2.5" width="3" height="9.5" rx="0.6" />
          <rect x="13.5" y="0" width="3" height="12" rx="0.6" />
        </svg>
        <svg viewBox="0 0 16 12" width="16" height="12">
          <path d="M8 9.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0-3.3c1.5 0 2.9.6 3.9 1.6l-1.2 1.2A3.7 3.7 0 0 0 8 8.1c-1 0-2 .4-2.7 1.1L4.1 8A5.5 5.5 0 0 1 8 6.3Zm0-3.4c2.4 0 4.6 1 6.2 2.6L13 6.7A6.8 6.8 0 0 0 8 4.7c-1.9 0-3.6.8-4.9 2L1.8 5.5A8.6 8.6 0 0 1 8 2.9Z" />
        </svg>
        <svg viewBox="0 0 25 12" width="25" height="12">
          <rect x="0.6" y="0.6" width="21" height="10.8" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect className="gf-status-battery" x="2.2" y="2.2" width="16.4" height="7.6" rx="1.4" />
          <rect x="22.4" y="3.6" width="1.8" height="4.8" rx="0.6" />
        </svg>
      </span>
    </div>
  );
}

function WifiOffIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M2 8.8A16 16 0 0 1 12 5c2.4 0 4.7.5 6.7 1.5M5.2 12.2A11 11 0 0 1 12 10c1.6 0 3.1.3 4.5 1M8.6 15.6A6 6 0 0 1 12 14.5c.8 0 1.6.2 2.3.5M12 19h.01M3 3l18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M20 12a8 8 0 1 1-2.2-5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20 4.5V9h-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AlertIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 4 21 20H3L12 4Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 10v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" />
    </svg>
  );
}

function KeysIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M7 10h.01M12 10h.01M17 10h.01M8 14h8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="m16 16 4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function TorchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12zM6 6h12M12 12v.01" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true">
      <path d="M12 5v14M19 12l-7 7-7-7" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GateHead({
  badge,
  tone,
  icon,
}: {
  badge: string;
  tone?: "gold" | "red";
  icon?: "wifi" | "refresh" | "alert";
}) {
  return (
    <div className="gf-head">
      <div>
        <div className="gf-event">Accra Sunset Sessions</div>
        <div className="gf-gate">Gate A · Yaw</div>
      </div>
      <span className={tone === "red" ? "gf-badge gf-badge-red" : "gf-badge"}>
        {icon === "wifi" ? <WifiOffIcon /> : null}
        {icon === "refresh" ? <RefreshIcon /> : null}
        {icon === "alert" ? <AlertIcon /> : null}
        {badge}
      </span>
    </div>
  );
}

function Verdict({
  tone,
  icon,
  title,
  children,
  extra,
  frame,
}: {
  tone: "valid" | "invalid" | "already";
  icon: "check" | "x" | "alert" | "ban" | "lock";
  title: string;
  children: ReactNode;
  extra?: ReactNode;
  frame?: "sc3" | "sc6";
}) {
  return (
    <main className={`gf-root gf-verdict gf-${tone}${frame ? ` gf-${frame}` : ""}`}>
      <StatusBar tone="dark" />
      <div className="gf-vbody">
        <VerdictIcon name={icon} />
        <h1 className="gf-vt">{title}</h1>
        {children}
      </div>
      <div className="gf-vfoot">
        {tone === "valid" ? (
          <div className="gf-progress" aria-hidden="true">
            <span />
          </div>
        ) : null}
        <div className="gf-next">{extra ?? "Next scan"}</div>
      </div>
    </main>
  );
}

function VerdictIcon({ name }: { name: "check" | "x" | "alert" | "ban" | "lock" }) {
  if (name === "check") {
    return (
      <svg className="gf-vicon" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <path d="M22 64 48 90 98 32" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "x") {
    return (
      <svg className="gf-vicon" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <path d="M30 30 90 90M90 30 30 90" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "ban") {
    return (
      <svg className="gf-vicon" viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
        <circle cx="60" cy="60" r="42" fill="none" stroke="currentColor" strokeWidth="10" />
        <path d="M32 32 88 88" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "lock") {
    return (
      <svg className="gf-vicon" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <rect x="22" y="54" width="76" height="50" rx="8" fill="none" stroke="currentColor" strokeWidth="11" />
        <path d="M38 54V36a22 22 0 0 1 44 0v18" fill="none" stroke="currentColor" strokeWidth="11" />
      </svg>
    );
  }
  return (
    <svg className="gf-vicon" viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
      <path d="M60 14 110 102H10L60 14Z" fill="none" stroke="currentColor" strokeWidth="12" strokeLinejoin="round" />
      <path d="M60 46v26" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
      <circle cx="60" cy="86" r="6" fill="currentColor" />
    </svg>
  );
}

export function GatePreview({ id }: { id: GateFrameId }) {
  switch (id) {
    case "s12":
      return (
        <main className="gf-root gf-scan">
          <StatusBar tone="light" />
          <div className="gf-scan-top">
            <span className="gf-close" aria-hidden="true">
              ×
            </span>
            <div className="gf-scan-title">
              <div className="gf-event">Accra Sunset Sessions</div>
              <div className="gf-gate">Gate A · Yaw</div>
            </div>
            <span className="gf-badge">
              <WifiOffIcon />
              Offline · pack ready
            </span>
          </div>
          <div className="gf-finder">
            <svg viewBox="0 0 250 250" width="250" height="250" aria-hidden="true">
              <path
                d="M4 50V20A16 16 0 0 1 20 4h30M200 4h30a16 16 0 0 1 16 16v30M246 200v30a16 16 0 0 1-16 16h-30M50 246H20A16 16 0 0 1 4 230v-30"
                fill="none"
                stroke="#fff"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </svg>
            <p>Point at the ticket QR</p>
          </div>
          <div className="gf-count">
            <div>
              <div className="gf-gate">Checked in</div>
              <div className="gf-count-n">
                248<span> / 412</span>
              </div>
            </div>
            <span className="gf-torch" aria-hidden="true">
              <TorchIcon />
            </span>
          </div>
          <div className="gf-scan-actions">
            <div className="gf-dark-btn">
              <KeysIcon />
              Enter backup code
            </div>
            <div className="gf-dark-btn">
              <SearchIcon />
              Find by name or phone
            </div>
          </div>
        </main>
      );
    case "s13a":
      return (
        <Verdict tone="valid" icon="check" title="VALID">
          <p className="gf-vlead">General Admission</p>
          <p className="gf-vsub">Ama Mensah · Admit 1</p>
          <p className="gf-vmono">9:41:07 PM · Gate A</p>
        </Verdict>
      );
    case "s13b":
      return (
        <Verdict tone="invalid" icon="x" title="INVALID">
          <p className="gf-vlead">Code too old</p>
          <p className="gf-vhelp">Don&apos;t let in yet. Ask the guest to open their live ticket. Screenshots don&apos;t work.</p>
        </Verdict>
      );
    case "s13c":
      return (
        <Verdict tone="already" icon="alert" title={"ALREADY\nSCANNED"}>
          <p className="gf-vlead">First scan 8:12 PM · Gate B</p>
          <p className="gf-vsub">Ama Mensah · 024 ••• 0142</p>
          <p className="gf-vhelp">Check the name and phone. Don&apos;t let in a second time; call a supervisor if the guest disagrees.</p>
        </Verdict>
      );
    case "sc0":
      return (
        <main className="gf-root gf-scan">
          <StatusBar tone="light" />
          <div className="gf-sc0-top">
            <div className="gf-event">Accra Sunset Sessions</div>
            <div className="gf-gate">Gate staff · Prince</div>
          </div>
          <div className="gf-sc0-body">
            <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="#fff" strokeWidth="1.8" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#fff" strokeWidth="1.8" />
            </svg>
            <h1>Enter your gate code</h1>
            <p>We sent a 6-digit code to +233 20 ••• 5512 on WhatsApp. This link is only for you and works on one phone.</p>
            <div className="gf-otp" aria-hidden="true">
              <span>5</span>
              <span>1</span>
              <span>6</span>
              <span />
              <span />
              <span />
            </div>
            <p className="gf-resend">Send a new code</p>
          </div>
          <div className="gf-vfoot">
            <div className="gf-next gf-next-ghost">Open scanner</div>
          </div>
        </main>
      );
    case "sc1":
      return (
        <main className="gf-root gf-scan">
          <StatusBar tone="light" />
          <GateHead badge="Syncing" icon="refresh" />
          <div className="gf-center">
            <DownloadIcon />
            <h1>Downloading tickets</h1>
            <p className="gf-pack">
              1,240 <span>/ 2,000</span>
            </p>
            <div className="gf-bar">
              <span />
            </div>
            <p className="gf-center-copy">Keep this screen open. Once done, scanning works with no internet.</p>
          </div>
          <div className="gf-vfoot">
            <div className="gf-next gf-next-disabled">Start scanning</div>
          </div>
        </main>
      );
    case "sc2":
      return (
        <main className="gf-root gf-scan gf-sc2">
          <StatusBar tone="light" />
          <GateHead badge="Not synced" tone="red" icon="alert" />
          <div className="gf-center">
            <span className="gf-wifi-fail">
              <WifiOffIcon size={56} />
            </span>
            <h1>Couldn&apos;t download tickets</h1>
            <p className="gf-center-copy">
              Connect to Wi-Fi or mobile data and try again. 37 scans made offline are saved on this phone and will upload when you&apos;re back online.
            </p>
          </div>
          <div className="gf-vfoot">
            <div className="gf-next gf-next-light">Try again</div>
            <p className="gf-find-alt">Find guest by name instead</p>
          </div>
        </main>
      );
    case "sc3":
      return (
        <Verdict tone="invalid" icon="ban" title={"WRONG\nEVENT"} frame="sc3">
          <p className="gf-vlead">Ticket is for Highlife Thursdays</p>
          <p className="gf-vhelp">Fri 4 Dec · +233 Jazz Bar. Don&apos;t let in.</p>
        </Verdict>
      );
    case "sc4":
      return (
        <main className="gf-root gf-scan">
          <StatusBar tone="light" />
          <GateHead badge="Offline" icon="wifi" />
          <div className="gf-find">
            <div className="gf-search">Ama</div>
            <p className="gf-matches">2 MATCHES · ASK FOR THE LAST 4 PHONE DIGITS</p>
            <div className="gf-guest">
              <div>
                <div className="gf-guest-name">Ama Mensah</div>
                <div className="gf-gate">General · 024 ••• 0142</div>
              </div>
              <span className="gf-admit">Admit</span>
            </div>
            <div className="gf-guest gf-guest-dim">
              <div>
                <div className="gf-guest-name">Ama Owusu</div>
                <div className="gf-gate">VIP · 020 ••• 7781</div>
              </div>
              <span className="gf-in">In at 8:01 PM</span>
            </div>
          </div>
        </main>
      );
    case "sc5":
      return (
        <main className="gf-root gf-scan">
          <StatusBar tone="light" />
          <GateHead badge="Offline" icon="wifi" />
          <div className="gf-backup">
            <p className="gf-gate">Backup code</p>
            <div className="gf-code">
              MT-7KQ4-9<span>2XF</span>
            </div>
            <p className="gf-key-help">
              Keypad shows only code characters (no 0, O, 1, I or look-alikes). 4 tries left. After 5 wrong codes, code entry locks for 5 minutes (QR
              scanning keeps working).
            </p>
            <div className="gf-keys">
              {KEYS.map((key) => (
                <span key={key}>{key}</span>
              ))}
            </div>
            <div className="gf-backup-actions">
              <div className="gf-dark-btn">Delete</div>
              <div className="gf-next gf-next-light">Check code</div>
            </div>
          </div>
        </main>
      );
    case "sc6":
      return (
        <main className="gf-root gf-verdict gf-already gf-sc6">
          <StatusBar tone="dark" />
          <div className="gf-vbody">
            <VerdictIcon name="lock" />
            <h1 className="gf-vt">LOCKED</h1>
            <p className="gf-vlead">5 wrong backup codes</p>
            <p className="gf-vhelp">Code entry opens again in 4:52. QR scanning is never locked. The organiser has been told and can unlock it sooner.</p>
          </div>
          <div className="gf-vfoot">
            <div className="gf-next">Back to scanning QR codes</div>
            <p className="gf-find-alt gf-find-alt-ink">Find guest by name instead</p>
          </div>
        </main>
      );
    case "sc8":
      return (
        <main className="gf-root gf-scan gf-sc8">
          <StatusBar tone="light" />
          <GateHead badge="Offline" icon="wifi" />
          <div className="gf-unlock">
            <span aria-hidden="true">✓</span> Unlocked by Kwesi. 5 tries again.
          </div>
          <div className="gf-backup">
            <p className="gf-gate">Backup code</p>
            <div className="gf-code gf-code-empty">MT-____-____</div>
            <p className="gf-key-help">If the scanner is offline, the unlock arrives when it next has signal. Otherwise it unlocks by itself after 5 minutes.</p>
            <div className="gf-next gf-next-light">Back to scanning QR codes</div>
          </div>
        </main>
      );
    default: {
      const never: never = id;
      return never;
    }
  }
}
