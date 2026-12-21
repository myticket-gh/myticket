import Link from "next/link";

import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import {
  adminOpsPreviewHref,
  adminOpsScreenFromFrame,
  type AdminOpsFrameId,
} from "@/lib/admin/ops-frames";

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <circle cx="8" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M11 12h9.2M17.2 12v3.2M20.2 12v2.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PasskeyScreen() {
  return (
    <AdminOpsShell screen="mfa-passkey" preview url="admin.myticket.gh/sign-in">
      <section className="ao-mfa">
        <span className="ao-badge">INTERNAL · OWNER ONLY</span>
        <h1>Confirm it&apos;s you</h1>
        <p>Signed in with Google as the owner account. One more step.</p>
        <div className="ao-key">
          <KeyIcon />
        </div>
        <Link className="ao-btn" href={adminOpsPreviewHref("today")} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
          Use passkey or security key
        </Link>
        <p>Uses this device&apos;s fingerprint, face or PIN, your phone, or a USB or NFC security key.</p>
        <Link className="ao-textlink" href={adminOpsPreviewHref("mfa-backup")}>
          Use authenticator app instead
        </Link>
        <Link className="ao-textlink" href={adminOpsPreviewHref("mfa-backup")}>
          Use a recovery code
        </Link>
        <p>Email and WhatsApp codes never work for admin.</p>
      </section>
    </AdminOpsShell>
  );
}

function BackupScreen() {
  return (
    <AdminOpsShell screen="mfa-backup" preview url="admin.myticket.gh/sign-in">
      <section className="ao-mfa">
        <span className="ao-badge">INTERNAL · OWNER ONLY</span>
        <h1>Use your backup</h1>
        <p className="ao-lead">Enter the 6-digit code from your authenticator app.</p>
        <div className="ao-otp" aria-hidden="true">
          <span>4</span>
          <span>8</span>
          <span>2</span>
          <span>0</span>
          <span>1</span>
          <span>9</span>
        </div>
        <div className="ao-or">or</div>
        <div className="ao-field">
          <label htmlFor="ao-recovery">Recovery code</label>
          <input id="ao-recovery" defaultValue="K7QF-2M9D" readOnly />
          <p className="ao-muted">One of the 10 codes you printed. Each works once.</p>
        </div>
        <Link className="ao-btn" href={adminOpsPreviewHref("today")} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", marginTop: 16 }}>
          Confirm
        </Link>
        <Link className="ao-textlink" href={adminOpsPreviewHref("mfa-passkey")}>
          Back to passkey
        </Link>
      </section>
    </AdminOpsShell>
  );
}

function TodayScreen() {
  return (
    <AdminOpsShell screen="today" preview url="admin.myticket.gh">
      <div className="ao-today">
        <h1>Today</h1>
        <div className="ao-stats today">
          <Link className="ao-stat" href="/preview/g1/ad3">
            <span>Organisers to verify</span>
            <strong>4</strong>
          </Link>
          <Link className="ao-stat" href={adminOpsPreviewHref("reports")}>
            <span>Reported events</span>
            <strong>2</strong>
          </Link>
          <Link className="ao-stat" href={adminOpsPreviewHref("limits")}>
            <span>Limit requests</span>
            <strong>3</strong>
          </Link>
          <Link className="ao-stat" href={adminOpsPreviewHref("refunds")}>
            <span>Refunds and disputes</span>
            <strong>1</strong>
          </Link>
          <Link className="ao-stat" href={adminOpsPreviewHref("payouts")}>
            <span>Payouts held for review</span>
            <strong>GH¢ 4,200.00</strong>
          </Link>
          <Link className="ao-stat" href="/preview/g1/ad9">
            <span>Featured to review</span>
            <strong>2</strong>
          </Link>
        </div>
        <Link className="ao-linkrow" href="/preview/g1/ad15">
          <span>
            <strong>Money owed</strong>
            <span className="ao-muted">1 organiser · sales paused until paid back</span>
          </span>
          <span className="ao-chip hold">GH¢ 6,000.00</span>
        </Link>
        <Link className="ao-linkrow" href={adminOpsPreviewHref("rules")}>
          <span>
            <strong>Automatic rules</strong>
            <span className="ao-muted">8 rules on · see what runs by itself</span>
          </span>
          <span className="ao-chip on">On</span>
        </Link>
        <Link className="ao-linkrow" href="/preview/g1/ad12">
          <span>
            <strong>Staff and roles</strong>
            <span className="ao-muted">just you (owner) · support role later</span>
          </span>
          <span className="ao-muted">1</span>
        </Link>
        <Link className="ao-linkrow" href="/preview/g1/ad10">
          <span>
            <strong>Users</strong>
            <span className="ao-muted">Search buyers and organisers</span>
          </span>
          <span aria-hidden="true">›</span>
        </Link>
        <Link className="ao-linkrow" href="/preview/g1/ad11">
          <span>
            <strong>Audit log</strong>
            <span className="ao-muted">every admin action, read-only</span>
          </span>
          <span aria-hidden="true">›</span>
        </Link>
        <p className="ao-section">SYSTEM</p>
        <div className="ao-linkrow">
          <span>
            <strong>Paystack webhooks</strong>
            <span className="ao-muted">last 1 hour · 0 waiting</span>
          </span>
          <span className="ao-chip ok">OK</span>
        </div>
        <div className="ao-linkrow">
          <span>
            <strong>Email and WhatsApp outbox</strong>
            <span className="ao-muted">0 waiting · 0 failed</span>
          </span>
          <span className="ao-chip ok">OK</span>
        </div>
        <div className="ao-linkrow">
          <span>
            <strong>Ticket sales today</strong>
            <span className="ao-muted">214 tickets</span>
          </span>
          <span className="ao-price">GH¢ 41,380.00</span>
        </div>
      </div>
    </AdminOpsShell>
  );
}

function ReportsScreen() {
  return (
    <AdminOpsShell screen="reports" preview url="admin.myticket.gh/reports">
      <AdminOpsHead title="Reported events" back={adminOpsPreviewHref("today")} />
      <div className="ao-split">
        <div>
          <div className="ao-tabs wide" role="tablist" aria-label="Report queues">
            <button className="ao-tab is-on" type="button" aria-pressed="true">
              Reports · 2
            </button>
            <button className="ao-tab" type="button" aria-pressed="false">
              New events flagged · 1
            </button>
          </div>
          <div className="ao-phone-only">
            <div className="ao-row">
              <span>
                <strong>Detty Night Mega Jam</strong>
                <span className="ao-muted">3 reports · scam or fake · Accra</span>
              </span>
              <span className="ao-chip count">3</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Afro Rave Kumasi</strong>
                <span className="ao-muted">1 report · wrong price</span>
              </span>
              <span className="ao-chip count soft">1</span>
            </div>
            <div className="ao-card">
              <h2>Detty Night Mega Jam</h2>
              <p className="ao-muted">Organiser verified 2 days ago · 42 tickets sold</p>
              <p>&quot;Venue says no event booked that night.&quot;</p>
              <div className="ao-actions">
                <button className="ao-ghost" type="button">
                  Dismiss
                </button>
                <button className="ao-btn" type="button">
                  Pause
                </button>
                <button className="ao-danger" type="button">
                  Freeze
                </button>
              </div>
            </div>
          </div>
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Detty Night Mega Jam</td>
                <td className="ao-muted">3 reports · scam or fake · Accra</td>
                <td>
                  <span className="ao-chip count">3</span>
                </td>
              </tr>
              <tr>
                <td>Afro Rave Kumasi</td>
                <td className="ao-muted">1 report · wrong price</td>
                <td>
                  <span className="ao-chip count soft">1</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p className="ao-note ao-phone-only">
            Automatic: the first scam report from a ticket holder held payouts and blocked Featured; 3 reports in 24 hours also
            pause sales. Freezing stops sales and payouts. Buyers are refunded the ticket price if the event is cancelled.
          </p>
        </div>
        <aside className="ao-side">
          <p className="ao-muted">Selected</p>
          <div className="ao-card">
            <strong>Detty Night Mega Jam</strong>
            <p className="ao-muted">Organiser verified 2 days ago · 42 tickets sold</p>
            <p>&quot;Venue says no event booked that night.&quot;</p>
            <div className="ao-actions">
              <button className="ao-ghost" type="button">
                Dismiss
              </button>
              <button className="ao-btn" type="button">
                Pause
              </button>
              <button className="ao-danger" type="button">
                Freeze
              </button>
            </div>
          </div>
          <p className="ao-note">
            Automatic: the first scam report from a ticket holder held payouts and blocked Featured; 3 reports in 24 hours also
            pause sales. Freezing stops sales and payouts. Buyers are refunded the ticket price if the event is cancelled.
          </p>
          <p className="ao-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </AdminOpsShell>
  );
}

function PayoutsScreen() {
  const actions = (
    <div className="ao-sticky">
      <button className="ao-ghost" type="button">
        Export CSV
      </button>
      <button className="ao-btn" type="button">
        Release hold
      </button>
    </div>
  );
  return (
    <AdminOpsShell screen="payouts" preview url="admin.myticket.gh/payouts" sticky={actions}>
      <AdminOpsHead title="Payouts" back={adminOpsPreviewHref("today")} />
      <div className="ao-split">
        <div>
          <div className="ao-stats payouts">
            <div className="ao-stat">
              <span>Paid today</span>
              <strong>GH¢ 18,250.00</strong>
            </div>
            <div className="ao-stat">
              <span>Waiting for events</span>
              <strong>GH¢ 96,400.00</strong>
            </div>
            <div className="ao-stat wide">
              <span>Held · needs you</span>
              <strong>GH¢ 4,200.00</strong>
            </div>
          </div>
          <p className="ao-note">
            Event money is paid by Transfer 72 hours after the event ends when nothing is open. Transfers today: GH¢ 18,250.00 of
            the GH¢ 500,000.00 daily limit (unconfirmed — pending Paystack).
          </p>
          <p className="ao-section">HELD · NEEDS YOU</p>
          <div className="ao-phone-only">
            <div className="ao-row">
              <span>
                <strong>Detty Night Mega Jam</strong>
                <span className="ao-muted">frozen · needs you</span>
              </span>
              <span className="ao-price">GH¢ 3,950.00</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Kasa Collective</strong>
                <span className="ao-muted">refund recovery after cancel</span>
              </span>
              <span className="ao-price">GH¢ 250.00</span>
            </div>
          </div>
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Detty Night Mega Jam</td>
                <td className="ao-muted">frozen · needs you</td>
                <td className="ao-price">GH¢ 3,950.00</td>
              </tr>
              <tr>
                <td>Kasa Collective</td>
                <td className="ao-muted">refund recovery after cancel</td>
                <td className="ao-price">GH¢ 250.00</td>
              </tr>
            </tbody>
          </table>
          <p className="ao-note">
            A 24-hour hold after a payout account change ends by itself when the new name matches the Ghana Card and nothing is
            flagged. Holds from reports and freezes wait for you.
          </p>
          <p className="ao-section">LEDGER CHECK</p>
          <div className="ao-phone-only">
            <div className="ao-row">
              <span>
                <strong>Ledger vs Paystack</strong>
                <span className="ao-muted">last run 6:00 AM</span>
              </span>
              <span className="ao-chip ok">Balanced · 0 pesewas</span>
            </div>
          </div>
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ledger vs Paystack</td>
                <td className="ao-muted">last run 6:00 AM</td>
                <td>
                  <span className="ao-chip ok">Balanced · 0 pesewas</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <aside className="ao-side">
          <p className="ao-muted">Selected</p>
          <strong>Detty Night Mega Jam</strong>
          <p className="ao-muted">frozen · needs you</p>
          <p className="ao-price">GH¢ 3,950.00</p>
          <div className="ao-actions" style={{ flexDirection: "column" }}>
            <button className="ao-ghost" type="button">
              Export CSV
            </button>
            <button className="ao-btn" type="button">
              Release hold
            </button>
          </div>
          <p className="ao-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </AdminOpsShell>
  );
}

function RefundsScreen() {
  return (
    <AdminOpsShell screen="refunds" preview url="admin.myticket.gh/refunds">
      <AdminOpsHead title="Refunds and disputes" back={adminOpsPreviewHref("today")} />
      <div className="ao-tabs" role="tablist" aria-label="Refund queues">
        <button className="ao-tab is-on" type="button" aria-pressed="true">
          Open · 1
        </button>
        <button className="ao-tab" type="button" aria-pressed="false">
          Waiting for you · 1
        </button>
        <button className="ao-tab" type="button" aria-pressed="false">
          Failed refunds · 1
        </button>
        <button className="ao-tab" type="button" aria-pressed="false">
          Closed
        </button>
      </div>
      <div className="ao-split">
        <div>
          <div className="ao-phone-only">
            <div className="ao-row">
              <span>
                <strong>Chargeback · card •• 4410</strong>
                <span className="ao-muted">Laugh Out Loud Accra · GH¢ 131.26</span>
              </span>
              <span className="ao-chip due">Due in 3 days</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Refund safety stop · Kasa Collective Live</strong>
                <span className="ao-muted">GH¢ 6,000.00 waiting · organiser would owe over GH¢ 2,000.00</span>
              </span>
              <span className="ao-chip hold">Needs you</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Failed refund · Yaw Boateng</strong>
                <span className="ao-muted">MoMo number closed · asked buyer</span>
              </span>
              <span className="ao-chip hold">Waiting</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Date-change refunds</strong>
                <span className="ao-muted">Accra Sunset Sessions · window to Mon 14 Dec</span>
              </span>
              <span className="ao-price">0 asked</span>
            </div>
          </div>
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Chargeback · card •• 4410</td>
                <td className="ao-muted">Laugh Out Loud Accra · GH¢ 131.26</td>
                <td>
                  <span className="ao-chip due">Due in 3 days</span>
                </td>
              </tr>
              <tr>
                <td>Refund safety stop · Kasa Collective Live</td>
                <td className="ao-muted">GH¢ 6,000.00 waiting · organiser would owe over GH¢ 2,000.00</td>
                <td>
                  <span className="ao-chip hold">Needs you</span>
                </td>
              </tr>
              <tr>
                <td>Failed refund · Yaw Boateng</td>
                <td className="ao-muted">MoMo number closed · asked buyer</td>
                <td>
                  <span className="ao-chip hold">Waiting</span>
                </td>
              </tr>
              <tr>
                <td>Date-change refunds</td>
                <td className="ao-muted">Accra Sunset Sessions · window to Mon 14 Dec</td>
                <td>0 asked</td>
              </tr>
            </tbody>
          </table>
          <p className="ao-note">Ticket price only. Fees are non-refundable. Every action is logged.</p>
        </div>
        <aside className="ao-side">
          <p className="ao-muted">Selected</p>
          <strong>Chargeback · card •• 4410</strong>
          <p className="ao-muted">Laugh Out Loud Accra · GH¢ 131.26</p>
          <p>
            <span className="ao-chip due">Due in 3 days</span>
          </p>
          <p className="ao-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </AdminOpsShell>
  );
}

function LimitsScreen() {
  const actions = (
    <div className="ao-sticky">
      <button className="ao-ghost" type="button">
        Decline
      </button>
      <button className="ao-btn" type="button">
        Approve (owner)
      </button>
    </div>
  );
  return (
    <AdminOpsShell screen="limits" preview url="admin.myticket.gh/limits" sticky={actions}>
      <AdminOpsHead title="Limit requests" back={adminOpsPreviewHref("today")} />
      <div className="ao-split">
        <div>
          <div className="ao-phone-only">
            <div className="ao-card">
              <h2>Kasa Collective · Accra Sunset Sessions</h2>
              <p className="ao-muted">Asks for GH¢ 10,000.00 · now GH¢ 3,000.00 (paused)</p>
              <p>&quot;Annual sunset show, 300 capacity. Vol. 1 and 2 ran with 96 and 180 guests.&quot;</p>
              <div className="ao-kv">
                <span>Verified</span>
                <span>Ghana Card · MoMo match</span>
              </div>
              <div className="ao-kv">
                <span>Past events</span>
                <span>2 free · 0 clean paid · 0 disputes</span>
              </div>
              <div className="ao-kv">
                <span>Waitlist</span>
                <span>12 people</span>
              </div>
            </div>
            <p className="ao-note">⛨ Raises above GH¢ 10,000.00 always need the owner. When a support role is added, support can only prepare these.</p>
            <div className="ao-row">
              <span>
                <strong>Grace Church Tema</strong>
                <span className="ao-muted">asks GH¢ 5,000.00</span>
              </span>
              <span className="ao-chip hold">Waiting</span>
            </div>
            <div className="ao-row">
              <span>
                <strong>Afro Rave Kumasi</strong>
                <span className="ao-muted">asks GH¢ 25,000.00 · owner only</span>
              </span>
              <span className="ao-chip owner">Owner</span>
            </div>
          </div>
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Kasa Collective · Accra Sunset Sessions</td>
                <td className="ao-muted">Asks for GH¢ 10,000.00 · now GH¢ 3,000.00 (paused)</td>
                <td>
                  <span className="ao-chip open">Open</span>
                </td>
              </tr>
              <tr>
                <td>Grace Church Tema</td>
                <td className="ao-muted">asks GH¢ 5,000.00</td>
                <td>
                  <span className="ao-chip hold">Waiting</span>
                </td>
              </tr>
              <tr>
                <td>Afro Rave Kumasi</td>
                <td className="ao-muted">asks GH¢ 25,000.00 · owner only</td>
                <td>
                  <span className="ao-chip owner">Owner</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <aside className="ao-side">
          <p className="ao-muted">Selected</p>
          <div className="ao-card">
            <strong>Kasa Collective · Accra Sunset Sessions</strong>
            <p className="ao-muted">Asks for GH¢ 10,000.00 · now GH¢ 3,000.00 (paused)</p>
            <p>&quot;Annual sunset show, 300 capacity. Vol. 1 and 2 ran with 96 and 180 guests.&quot;</p>
            <div className="ao-kv">
              <span>Verified</span>
              <span>Ghana Card · MoMo match</span>
            </div>
            <div className="ao-kv">
              <span>Past events</span>
              <span>2 free · 0 clean paid · 0 disputes</span>
            </div>
            <div className="ao-kv">
              <span>Waitlist</span>
              <span>12 people</span>
            </div>
          </div>
          <p className="ao-note">⛨ Raises above GH¢ 10,000.00 always need the owner. When a support role is added, support can only prepare these.</p>
          <div className="ao-actions" style={{ flexDirection: "column" }}>
            <button className="ao-ghost" type="button">
              Decline
            </button>
            <button className="ao-btn" type="button">
              Approve (owner)
            </button>
          </div>
          <p className="ao-note">After an action, the next item in this queue opens here.</p>
        </aside>
      </div>
    </AdminOpsShell>
  );
}

const RULES = [
  {
    group: "ORGANISERS AND EVENTS",
    items: [
      { title: "New event check", detail: "text and poster checked; a flag keeps it live but holds payouts and blocks Featured · D-128" },
      { title: "Payout name match", detail: "account name vs Ghana Card name; a mismatch asks the organiser to fix it · D-126" },
      { title: "Reports", detail: "1 scam report from a ticket holder holds payouts; 3 in 24 hours also pause sales · D-129" },
    ],
  },
  {
    group: "MONEY",
    items: [
      { title: "Payout release", detail: "pays an event's held money to the organiser's verified account 72 hours after it ends, when every check passes · D-145" },
      { title: "Sales limit raises", detail: "up to GH¢ 10,000.00 when the checks pass; above that needs you · D-127" },
      { title: "Payout change hold", detail: "24-hour hold ends by itself when the names match and nothing is flagged · D-132" },
      { title: "Refund safety stop", detail: "over GH¢ 2,000.00 owed, the rest of the refund waits for you · D-130" },
    ],
  },
  {
    group: "FEATURED",
    items: [{ title: "Featured checks", detail: "all 8 checks pass: approved; any fail waits for you · D-124" }],
  },
] as const;

function RulesScreen() {
  return (
    <AdminOpsShell screen="rules" preview url="myticket.gh/admin">
      <AdminOpsHead title="Automatic rules" back={adminOpsPreviewHref("today")} />
      <p className="ao-note">
        These approve, hold or release by themselves. They never refuse, freeze or cancel, and never send money anywhere except an
        organiser&apos;s verified payout account.
      </p>
      {RULES.map((group) => (
        <section key={group.group}>
          <p className="ao-section">{group.group}</p>
          {group.items.map((item) => (
            <div className="ao-rule" key={item.title}>
              <span>
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </span>
              <span className="ao-toggle" aria-hidden="true" />
            </div>
          ))}
        </section>
      ))}
      <div className="ao-pause">
        <span>
          <strong>Pause all payouts</strong>
          <p>Stops every Transfer at once, automatic or by hand, until you turn it back on. Money stays held. Asks for your passkey.</p>
        </span>
        <span className="ao-toggle off" aria-hidden="true" />
      </div>
      <p className="ao-note">Turning a rule off asks for your passkey. Every automatic action shows as System in the audit log.</p>
    </AdminOpsShell>
  );
}

export function AdminOpsPreview({ id }: { id: AdminOpsFrameId }) {
  const screen = adminOpsScreenFromFrame(id);
  switch (screen) {
    case "mfa-passkey":
      return <PasskeyScreen />;
    case "mfa-backup":
      return <BackupScreen />;
    case "today":
      return <TodayScreen />;
    case "reports":
      return <ReportsScreen />;
    case "payouts":
      return <PayoutsScreen />;
    case "refunds":
      return <RefundsScreen />;
    case "limits":
      return <LimitsScreen />;
    case "rules":
      return <RulesScreen />;
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}
