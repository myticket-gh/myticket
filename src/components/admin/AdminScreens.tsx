import type { ReactNode } from "react";

import {
  ADMIN_NAV,
  FEATURED_CHECKS,
  SAMPLE_AUDIT,
  SAMPLE_VERIFICATIONS,
  liveHref,
  previewHref,
  type AdminScreen,
} from "@/lib/admin/model";
import { footerHref } from "@/lib/nav/public-links";

type HrefFn = (screen: AdminScreen) => string;

function hrefs(preview: boolean): HrefFn {
  return preview ? previewHref : liveHref;
}

function StatusBar() {
  return (
    <div className="ad-status" aria-hidden="true">
      <span>9:41</span>
      <span className="ad-status-icons">
        <svg className="ad-status-signal" viewBox="0 0 18 12" width="18" height="12">
          <rect x="0" y="7" width="3" height="5" rx="0.6" />
          <rect x="4.5" y="5" width="3" height="7" rx="0.6" />
          <rect x="9" y="2.5" width="3" height="9.5" rx="0.6" />
          <rect x="13.5" y="0" width="3" height="12" rx="0.6" />
        </svg>
        <svg className="ad-status-wifi" viewBox="0 0 16 12" width="16" height="12">
          <path d="M8 9.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0-3.3c1.5 0 2.9.6 3.9 1.6l-1.2 1.2A3.7 3.7 0 0 0 8 8.1c-1 0-2 .4-2.7 1.1L4.1 8A5.5 5.5 0 0 1 8 6.3Zm0-3.4c2.4 0 4.6 1 6.2 2.6L13 6.7A6.8 6.8 0 0 0 8 4.7c-1.9 0-3.6.8-4.9 2L1.8 5.5A8.6 8.6 0 0 1 8 2.9Z" />
        </svg>
        <svg viewBox="0 0 25 12" width="25" height="12">
          <rect x="0.6" y="0.6" width="21" height="10.8" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect className="ad-status-battery-fill" x="2.2" y="2.2" width="16.4" height="7.6" rx="1.4" />
          <rect x="22.4" y="3.6" width="1.8" height="4.8" rx="0.6" />
        </svg>
      </span>
    </div>
  );
}

function Chrome({ url }: { url: string }) {
  return (
    <div className="ad-chrome" aria-hidden="true">
      <div className="ad-dots">
        <span />
        <span />
        <span />
      </div>
      <div className="ad-url">{url}</div>
    </div>
  );
}

function TopBar({
  screen,
  preview,
}: {
  screen: AdminScreen;
  preview: boolean;
}) {
  const current =
    screen === "verification"
      ? "verifications"
      : screen === "featured-review"
        ? "featured"
        : screen === "flagged"
          ? "reports"
          : screen === "refunds" || screen === "debts"
            ? "payouts"
            : screen === "staff" || screen === "sign-in"
              ? "today"
              : screen;
  return (
    <header className="ad-top">
      <span className="ad-brand">My Ticket</span>
      <span className="ad-badge">INTERNAL · OWNER ONLY</span>
      <nav className="ad-nav" aria-label="Admin">
        {ADMIN_NAV.map((item) => (
          <a
            key={item.href}
            href={preview ? previewNav(item.screen) : item.href}
            aria-current={current === item.screen ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <span className="ad-owner">Owner</span>
    </header>
  );
}

function previewNav(screen: string): string {
  switch (screen) {
    case "verifications":
      return "/preview/g1/ad3";
    case "reports":
      return "/preview/g1/ad5f";
    case "payouts":
      return "/preview/g1/ad7w";
    case "featured":
      return "/preview/g1/ad9";
    case "users":
      return "/preview/g1/ad10";
    case "audit":
      return "/preview/g1/ad11";
    default:
      return "/preview/g1/ad3";
  }
}

function Footer() {
  return (
    <footer className="ad-foot">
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

function Head({ title, back }: { title: string; back?: string }) {
  return (
    <div className="ad-head">
      {back ? (
        <a className="ad-back" href={back} aria-label="Back">
          ‹
        </a>
      ) : null}
      <h1>{title}</h1>
    </div>
  );
}

function Shell({
  screen,
  preview,
  url,
  showTop = true,
  sticky,
  children,
}: {
  screen: AdminScreen;
  preview: boolean;
  url: string;
  showTop?: boolean;
  sticky?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ad-root" data-preview={preview ? "true" : "false"} data-admin-screen={screen}>
      {preview ? <StatusBar /> : null}
      {preview ? <Chrome url={url} /> : null}
      {showTop ? <TopBar screen={screen} preview={preview} /> : null}
      <main className="ad-main">{children}</main>
      {sticky}
      <Footer />
    </div>
  );
}

export function AdminSignInScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="sign-in" preview={preview} url="admin.myticket.gh/sign-in">
      <section className="ad-signin">
        <span className="ad-badge">INTERNAL · OWNER ONLY</span>
        <h1>My Ticket Admin</h1>
        <p>Only the owner (Outer Space) has admin access for now. A support role comes later. Every action is logged.</p>
        <a
          className="ad-btn"
          href={preview ? "/preview/g1/ad3" : "/auth/sign-in?returnTo=/admin"}
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}
        >
          Sign in with Google
        </a>
        <p>Then confirm with your passkey or security key. Any other account is refused.</p>
      </section>
    </Shell>
  );
}

export function AdminVerificationsScreen({ preview }: { preview: boolean }) {
  const to = hrefs(preview);
  return (
    <Shell screen="verifications" preview={preview} url="admin.myticket.gh/organisers">
      <Head title="Verify organisers" back={preview ? "/preview/g1/ad1" : "/admin"} />
      <div className="ad-tabs" role="tablist" aria-label="Verification queues">
        <button className="ad-tab is-on" type="button" aria-pressed="true">
          Waiting · 4
        </button>
        <button className="ad-tab" type="button" aria-pressed="false">
          Needs fix · 1
        </button>
        <button className="ad-tab" type="button" aria-pressed="false">
          Verified
        </button>
      </div>
      <div className="ad-split">
        <div>
          <div className="ad-phone-list">
            {SAMPLE_VERIFICATIONS.map((row) => (
              <a key={row.id} className="ad-row" href={row.id === "org-1" ? to("verification") : to("verifications")}>
                <span>
                  <strong>{row.title}</strong>
                  <span className="ad-muted">{row.detail}</span>
                </span>
                <span className={`ad-chip ${row.tone}`}>{row.status}</span>
              </a>
            ))}
          </div>
          <table className="ad-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_VERIFICATIONS.map((row) => (
                <tr key={row.id}>
                  <td>
                    <a href={row.id === "org-1" ? to("verification") : to("verifications")}>{row.title}</a>
                  </td>
                  <td className="ad-muted">{row.detail}</td>
                  <td>
                    <span className={`ad-chip ${row.tone}`}>{row.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <aside className="ad-side">
          <p className="ad-muted">Selected</p>
          <strong>Kwesi Asante · Kasa Collective</strong>
          <p className="ad-muted">Ghana Card + MoMo · sent 2 h ago</p>
          <p>
            <span className="ad-chip wait">Waiting</span>
          </p>
          <p className="ad-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </Shell>
  );
}

export function AdminVerificationScreen({ preview }: { preview: boolean }) {
  const to = hrefs(preview);
  const actions = (
    <div className="ad-sticky">
      <button className="ad-ghost" type="button">
        Needs fix
      </button>
      <button className="ad-btn" type="button">
        Approve (owner)
      </button>
    </div>
  );
  return (
    <Shell screen="verification" preview={preview} url="admin.myticket.gh/organisers/kasa-collective" sticky={actions}>
      <div className="ad-split">
        <div>
          <Head title="Kasa Collective" back={to("verifications")} />
          <div className="ad-card">
            <div className="ad-kv">
              <span>Ghana Card name</span>
              <span>KWESI ASANTE</span>
            </div>
            <div className="ad-kv">
              <span>MoMo account name</span>
              <span>KWESI ASANTE</span>
            </div>
            <div className="ad-kv">
              <span>Paystack Transfer recipient</span>
              <span>saved · no payouts yet</span>
            </div>
            <div className="ad-kv">
              <span>Phone</span>
              <span>+233 24 ••• 0142</span>
            </div>
          </div>
          <p className="ad-okline">✓ Names match (checked automatically)</p>
          <p className="ad-muted">
            Paystack Resolve Account name vs Ghana Card name (MoMo network coverage not confirmed). You still check the Ghana
            Card photo by hand.
          </p>
          <p className="ad-label">HISTORY</p>
          <div className="ad-row">
            <span>
              <strong>Sunset Sessions Vol. 2</strong>
              <span className="ad-muted">Free · 180 went · free events don’t count as clean</span>
            </span>
            <span className="ad-chip later">Ended</span>
          </div>
          <div className="ad-row">
            <span>
              <strong>Reports</strong>
              <span className="ad-muted">none</span>
            </span>
          </div>
          <label className="ad-label" htmlFor="ad-verify-note">
            Note (saved to audit log)
          </label>
          <input id="ad-verify-note" className="ad-field" placeholder="Why you approved or asked for a fix" />
        </div>
        <aside className="ad-side">
          <div className="ad-actions desktop-side">
            <button className="ad-ghost" type="button">
              Needs fix
            </button>
            <button className="ad-btn" type="button">
              Approve (owner)
            </button>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

export function AdminFlaggedScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="flagged" preview={preview} url="myticket.gh/admin">
      <Head title="Reported events" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-tabs">
        <button className="ad-tab" type="button">
          Reports · 2
        </button>
        <button className="ad-tab is-on" type="button" aria-pressed="true">
          New events flagged · 1
        </button>
      </div>
      <div className="ad-row">
        <span>
          <strong>Free Money Party Tema</strong>
          <span className="ad-muted">poster check flagged · 9:14 AM</span>
        </span>
        <span className="ad-chip hold">Payouts held</span>
      </div>
      <div className="ad-card">
        <h2>Free Money Party Tema</h2>
        <p className="ad-muted">New organiser · on sale · 6 tickets sold</p>
        <p>Check found: a phone number in the poster and the words “pay outside”.</p>
        <div className="ad-actions">
          <button className="ad-ghost" type="button">
            Dismiss
          </button>
          <button className="ad-danger" type="button">
            Freeze
          </button>
        </div>
      </div>
      <p className="ad-note">The event stays on sale, but its payouts are held and Featured is blocked until you look. Dismiss clears the flag.</p>
    </Shell>
  );
}

export function AdminRefundsScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="refunds" preview={preview} url="myticket.gh/admin">
      <Head title="Refunds and disputes" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-tabs">
        <button className="ad-tab" type="button">
          Open · 1
        </button>
        <button className="ad-tab is-on" type="button" aria-pressed="true">
          Waiting for you · 1
        </button>
        <button className="ad-tab" type="button">
          Failed refunds · 1
        </button>
        <button className="ad-tab" type="button">
          Closed
        </button>
      </div>
      <div className="ad-card">
        <h2>Kasa Collective Live · refunds after reports</h2>
        <p className="ad-muted">Organiser Kwesi Asante · paid out, then 2 “didn’t happen” reports</p>
        <div className="ad-kv">
          <span>Taken from released money (ended cleanly) · 36 buyers</span>
          <span className="ad-price">GH¢ 9,000.00</span>
        </div>
        <div className="ad-kv">
          <span>Waiting for you · 24 buyers</span>
          <span className="ad-price">GH¢ 6,000.00</span>
        </div>
        <div className="ad-kv">
          <span>Organiser would owe (stop at GH¢ 2,000.00)</span>
          <span className="ad-price">GH¢ 6,000.00</span>
        </div>
        <div className="ad-kv">
          <span>My Ticket Paystack balance</span>
          <span className="ad-price">GH¢ 14,200.00</span>
        </div>
        <div className="ad-actions">
          <button className="ad-ghost" type="button">
            Keep waiting
          </button>
          <button className="ad-btn" type="button">
            Refund the rest
          </button>
        </div>
      </div>
      <p className="ad-note">Buyers see “Refund in progress” until you decide. Ticket price only; fees are non-refundable. Every action is logged.</p>
    </Shell>
  );
}

export function AdminFeaturedScreen({ preview }: { preview: boolean }) {
  const to = hrefs(preview);
  return (
    <Shell screen="featured" preview={preview} url="admin.myticket.gh/featured">
      <Head title="Featured slots" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-tabs">
        <button className="ad-tab is-on" type="button" aria-pressed="true">
          Calendar
        </button>
        <a className="ad-tab" href={to("featured-review")}>
          To review · 2
        </a>
      </div>
      <p className="ad-section">ACCRA · DISCOVER</p>
      <div className="ad-day">
        <span>
          <strong>Sat 19 Dec</strong>
          <span className="ad-muted">2 of 3 taken · Kasa Collective (Accra), Grace Church (All 4 cities)</span>
        </span>
        <span className="ad-price">GH¢ 100.00/day</span>
      </div>
      <div className="ad-day">
        <span>
          <strong>Sun 20 Dec</strong>
          <span className="ad-muted">1 of 3 taken</span>
        </span>
        <span className="ad-price">GH¢ 100.00/day</span>
      </div>
      <p className="ad-section">ALL 4 CITIES</p>
      <div className="ad-day">
        <span>
          <strong>Sat 19 Dec</strong>
          <span className="ad-muted">1 of 3 taken · Grace Church</span>
        </span>
        <span className="ad-price">GH¢ 250.00/day</span>
      </div>
      <p className="ad-section">TOP OF A CATEGORY</p>
      <div className="ad-day">
        <span>
          <strong>Music in Accra</strong>
          <span className="ad-muted">1 of 3 taken</span>
        </span>
        <span className="ad-price">GH¢ 40.00/day</span>
      </div>
      <p className="ad-note">
        Up to 3 Featured a day per city row; All 4 cities slots count toward each city’s 3. 3 per category per city a day. Paid
        placements are always labelled “Featured”. New slots wait for owner review before they show.
      </p>
    </Shell>
  );
}

export function AdminUsersScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="users" preview={preview} url="admin.myticket.gh/users">
      <Head title="Users" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-search-wrap">
        <span aria-hidden="true">⌕</span>
        <input className="ad-search" defaultValue="024 412" aria-label="Search users" />
      </div>
      <div className="ad-row">
        <span>
          <strong>Ama Mensah</strong>
          <span className="ad-muted">buyer · +233 24 412 3456 · 3 orders</span>
        </span>
        <span className="ad-chip ok">Active</span>
      </div>
      <div className="ad-card">
        <h2>Ama Mensah</h2>
        <p className="ad-muted">Joined 2 Nov · Google + passkey</p>
        <div className="ad-actions">
          <button className="ad-ghost" type="button">
            Resend tickets
          </button>
          <button className="ad-danger" type="button">
            Block user
          </button>
        </div>
      </div>
      <p className="ad-note">Phones and emails are masked unless you open a record. Opening one is logged.</p>
    </Shell>
  );
}

export function AdminAuditScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="audit" preview={preview} url="admin.myticket.gh/audit-log">
      <Head title="Audit log" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-split">
        <div>
          <div className="ad-phone-list">
            {SAMPLE_AUDIT.map((row) => (
              <div key={row.title} className="ad-audit">
                <span>
                  <strong>{row.title}</strong>
                  <span className="ad-muted">{row.detail}</span>
                </span>
                <span className="tag">{row.tag}</span>
              </div>
            ))}
          </div>
          <table className="ad-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_AUDIT.map((row) => (
                <tr key={row.title}>
                  <td>{row.title}</td>
                  <td className="ad-muted">{row.detail}</td>
                  <td className="ad-muted">{row.tag}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ad-note">Read-only. Entries can’t be edited or deleted.</p>
        </div>
        <aside className="ad-side">
          <p className="ad-muted">Selected</p>
          <strong>Approved Kasa Collective</strong>
          <p className="ad-muted">by Outer Space (owner) · 10:14 AM</p>
          <p className="ad-muted">verify</p>
          <p className="ad-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </Shell>
  );
}

export function AdminStaffScreen({ preview }: { preview: boolean }) {
  return (
    <Shell
      screen="staff"
      preview={preview}
      url="admin.myticket.gh/staff"
      sticky={
        <div className="ad-sticky">
          <button className="ad-ghost" type="button" disabled>
            Add staff · after launch
          </button>
        </div>
      }
    >
      <h1 className="ad-staff-title">Staff and roles</h1>
      <div className="ad-split">
        <div>
          <div className="ad-row">
            <span>
              <strong>Outer Space</strong>
              <span className="ad-muted">Owner · every admin screen · approves big limit raises</span>
            </span>
            <span className="ad-chip you">You</span>
          </div>
          <div className="ad-card">
            <div className="ad-row" style={{ border: 0, paddingTop: 0 }}>
              <strong>Support role</strong>
              <span className="ad-chip later">Later</span>
            </div>
            <p>
              <strong>Can:</strong> check organiser documents, handle reports, resend tickets, prepare limit raises up to GH¢
              10,000.00.
            </p>
            <p>
              <strong>Can’t:</strong> release payouts, approve raises above GH¢ 10,000.00, freeze organisers, or add staff.
            </p>
          </div>
          <p className="ad-note">Adding staff is turned off until the support role is approved. Every change here goes to the audit log.</p>
        </div>
        <aside className="ad-side">
          <button className="ad-ghost" type="button" disabled>
            Add staff · after launch
          </button>
        </aside>
      </div>
    </Shell>
  );
}

export function AdminFeaturedReviewScreen({ preview }: { preview: boolean }) {
  const to = hrefs(preview);
  const actions = (
    <div className="ad-sticky">
      <button className="ad-ghost" type="button">
        Refuse and refund
      </button>
      <button className="ad-btn" type="button">
        Approve (owner)
      </button>
    </div>
  );
  return (
    <Shell screen="featured-review" preview={preview} url="admin.myticket.gh/featured/review" sticky={actions}>
      <div className="ad-split">
        <div>
          <Head title="Featured to review" back={to("featured")} />
          <div className="ad-card">
            <div className="ad-poster" aria-hidden="true">
              <span className="blob-a" />
              <span className="blob-b" />
              <span className="feat">Featured</span>
              <h2>
                TAKORADI
                <br />
                BEACH JAM
              </h2>
            </div>
            <p>
              <strong>Takoradi Beach Jam · All 4 cities</strong>
            </p>
            <p className="ad-muted">Fri 18 – Sat 19 Dec · paid GH¢ 509.94 (GH¢ 500.00 + Payment fee) · organiser verified</p>
          </div>
          <p className="ad-label">AUTOMATIC CHECKS · 7 OF 8 PASSED</p>
          {FEATURED_CHECKS.map((check) => (
            <p key={check.label} className={check.ok ? "ad-check" : "ad-check fail"}>
              <span aria-hidden="true">{check.ok ? "✓" : "⚠"}</span>
              <span>{check.label}</span>
            </p>
          ))}
          <p className="ad-note">One check failed, so this waits for you. If it isn’t reviewed before its day starts, it doesn’t run and the slot price is refunded.</p>
          <label className="ad-label" htmlFor="ad-featured-reason">
            Reason (sent to the organiser if refused)
          </label>
          <input id="ad-featured-reason" className="ad-field" placeholder="e.g. Poster shows a phone number" />
          <p className="ad-note">Refuse only for safety or policy: fake or scam, illegal, misleading, or payout not verified. Refusing refunds GH¢ 500.00; the Payment fee is not refunded.</p>
        </div>
        <aside className="ad-side">
          <div className="ad-actions desktop-side">
            <button className="ad-ghost" type="button">
              Refuse and refund
            </button>
            <button className="ad-btn" type="button">
              Approve (owner)
            </button>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

export function AdminDebtsScreen({ preview }: { preview: boolean }) {
  return (
    <Shell screen="debts" preview={preview} url="myticket.gh/admin">
      <Head title="Money owed" back={preview ? "/preview/g1/ad3" : "/admin"} />
      <div className="ad-tabs">
        <button className="ad-tab is-on" type="button" aria-pressed="true">
          Open · 1
        </button>
        <button className="ad-tab" type="button">
          Frozen · 0
        </button>
        <button className="ad-tab" type="button">
          Paid back · 3
        </button>
      </div>
      <div className="ad-row">
        <span>
          <strong>Kasa Collective</strong>
          <span className="ad-muted">Kasa Collective Live refunds · since Tue 22 Dec · freeze date Tue 5 Jan</span>
        </span>
        <span className="ad-stack">
          <strong className="ad-price">GH¢ 6,000.00</strong>
          <span className="ad-chip hold">Sales paused</span>
        </span>
      </div>
      <div className="ad-card">
        <h2>Kasa Collective · GH¢ 6,000.00</h2>
        <p className="ad-muted">Refunds after 2 “didn’t happen” reports</p>
        <div className="ad-kv">
          <span>Taken from released money</span>
          <span className="ad-price">GH¢ 9,000.00</span>
        </div>
        <div className="ad-kv">
          <span>Still owed</span>
          <span className="ad-price">GH¢ 6,000.00</span>
        </div>
        <div className="ad-kv">
          <span>Held for upcoming events (not used)</span>
          <span className="ad-price">GH¢ 9,600.00</span>
        </div>
        <div className="ad-kv">
          <span>Reminders sent</span>
          <span>Tue 22 Dec, Fri 1 Jan</span>
        </div>
        <div className="ad-actions">
          <button className="ad-ghost" type="button">
            Send reminder
          </button>
          <button className="ad-btn" type="button">
            Freeze (owner)
          </button>
        </div>
      </div>
      <p className="ad-note">
        Debts are recovered only from money released after an organiser’s events end cleanly, never from money held for an event
        that hasn’t happened. Every action is logged.
      </p>
    </Shell>
  );
}

export function AdminScreenView({ screen, preview }: { screen: AdminScreen; preview: boolean }) {
  switch (screen) {
    case "sign-in":
      return <AdminSignInScreen preview={preview} />;
    case "verifications":
      return <AdminVerificationsScreen preview={preview} />;
    case "verification":
      return <AdminVerificationScreen preview={preview} />;
    case "flagged":
      return <AdminFlaggedScreen preview={preview} />;
    case "refunds":
      return <AdminRefundsScreen preview={preview} />;
    case "featured":
      return <AdminFeaturedScreen preview={preview} />;
    case "users":
      return <AdminUsersScreen preview={preview} />;
    case "audit":
      return <AdminAuditScreen preview={preview} />;
    case "staff":
      return <AdminStaffScreen preview={preview} />;
    case "featured-review":
      return <AdminFeaturedReviewScreen preview={preview} />;
    case "debts":
      return <AdminDebtsScreen preview={preview} />;
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}
