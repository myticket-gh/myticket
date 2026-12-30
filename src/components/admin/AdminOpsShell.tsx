import "@/styles/gate-wave5d.css";
import type { ReactNode } from "react";

import { ADMIN_OPS_NAV, type AdminOpsScreen } from "@/lib/admin/ops-frames";
import { footerHref } from "@/lib/nav/public-links";
import "@/styles/admin-ops.css";

function StatusBar() {
  return (
    <div className="ao-status" aria-hidden="true">
      <span>9:41</span>
      <span className="ao-status-icons">
        <svg className="ao-status-signal" viewBox="0 0 18 12" width="18" height="12">
          <rect x="0" y="7" width="3" height="5" rx="0.6" />
          <rect x="4.5" y="5" width="3" height="7" rx="0.6" />
          <rect x="9" y="2.5" width="3" height="9.5" rx="0.6" />
          <rect x="13.5" y="0" width="3" height="12" rx="0.6" />
        </svg>
        <svg className="ao-status-wifi" viewBox="0 0 16 12" width="16" height="12">
          <path d="M8 9.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0-3.3c1.5 0 2.9.6 3.9 1.6l-1.2 1.2A3.7 3.7 0 0 0 8 8.1c-1 0-2 .4-2.7 1.1L4.1 8A5.5 5.5 0 0 1 8 6.3Zm0-3.4c2.4 0 4.6 1 6.2 2.6L13 6.7A6.8 6.8 0 0 0 8 4.7c-1.9 0-3.6.8-4.9 2L1.8 5.5A8.6 8.6 0 0 1 8 2.9Z" />
        </svg>
        <svg viewBox="0 0 25 12" width="25" height="12">
          <rect x="0.6" y="0.6" width="21" height="10.8" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect className="ao-status-battery-fill" x="2.2" y="2.2" width="16.4" height="7.6" rx="1.4" />
          <rect x="22.4" y="3.6" width="1.8" height="4.8" rx="0.6" />
        </svg>
      </span>
    </div>
  );
}

function Chrome({ url }: { url: string }) {
  return (
    <div className="ao-chrome" aria-hidden="true">
      <div className="ao-dots">
        <span />
        <span />
        <span />
      </div>
      <div className="ao-url">{url}</div>
    </div>
  );
}

function currentNav(screen: AdminOpsScreen): string {
  switch (screen) {
    case "today":
      return "today";
    case "reports":
      return "reports";
    case "payouts":
    case "refunds":
      return "payouts";
    case "limits":
    case "rules":
      return "today";
    case "mfa-passkey":
    case "mfa-backup":
      return "today";
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}

function TopBar({
  screen,
  preview,
}: {
  screen: AdminOpsScreen;
  preview: boolean;
}) {
  const current = currentNav(screen);
  return (
    <header className="ao-top">
      <span className="ao-brand">My Ticket</span>
      <span className="ao-badge">INTERNAL · OWNER ONLY</span>
      <nav className="ao-nav" aria-label="Admin">
        {ADMIN_OPS_NAV.map((item) => (
          <a
            key={item.href}
            href={preview ? item.preview : item.href}
            aria-current={current === item.screen ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <span className="ao-owner">Owner</span>
    </header>
  );
}

function Footer() {
  return (
    <footer className="ao-foot">
      <span>© 2026 My Ticket</span>
      <span>
        <a href={footerHref.help}>Help centre</a>
        <a href={footerHref.terms}>Terms</a>
        <a href={footerHref.privacy}>Privacy</a>
        <a href={footerHref.contact}>Contact us</a>
      </span>
    </footer>
  );
}

export function AdminOpsHead({ title, back }: { title: string; back?: string }) {
  return (
    <div className="ao-head">
      {back ? (
        <a className="ao-back" href={back} aria-label="Back">
          ‹
        </a>
      ) : null}
      <h1>{title}</h1>
    </div>
  );
}

export function AdminOpsShell({
  screen,
  preview,
  url,
  showTop = true,
  sticky,
  children,
}: {
  screen: AdminOpsScreen;
  preview: boolean;
  url: string;
  showTop?: boolean;
  sticky?: ReactNode;
  children: ReactNode;
}) {
  const mfa = screen === "mfa-passkey" || screen === "mfa-backup";
  return (
    <div
      className="ao-root"
      data-preview={preview ? "true" : "false"}
      data-admin-ops={screen}
      data-mfa={mfa ? "true" : "false"}
    >
      {preview ? <StatusBar /> : null}
      {preview ? <Chrome url={url} /> : null}
      {showTop ? <TopBar screen={screen} preview={preview} /> : null}
      <main className="ao-main">{children}</main>
      {sticky}
      <Footer />
    </div>
  );
}
