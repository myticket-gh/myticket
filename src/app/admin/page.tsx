import Link from "next/link";

import { AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { listFailedRefunds } from "@/lib/payments/refund-retry";
import { formatCedis } from "@/lib/fees/quote";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const failed = await listFailedRefunds().catch(() => []);
  return (
    <AdminOpsShell screen="today" preview={false} url="admin.myticket.gh">
      <div className="ao-today">
        <h1>Today</h1>
        <div className="ao-stats today">
          <Link className="ao-stat" href="/admin/verifications">
            <span>Organisers to verify</span>
            <strong>4</strong>
          </Link>
          <Link className="ao-stat" href="/admin/reports">
            <span>Reported events</span>
            <strong>2</strong>
          </Link>
          <Link className="ao-stat" href="/admin/limits">
            <span>Limit requests</span>
            <strong>3</strong>
          </Link>
          <Link className="ao-stat" href="/admin/refunds">
            <span>Refunds and disputes</span>
            <strong>1</strong>
          </Link>
          <Link className="ao-stat" href="/admin/payouts">
            <span>Payouts held for review</span>
            <strong>GH¢ 4,200.00</strong>
          </Link>
          <Link className="ao-stat" href="/admin/featured">
            <span>Featured to review</span>
            <strong>2</strong>
          </Link>
        </div>
        <Link className="ao-linkrow" href="/admin/debts">
          <span>
            <strong>Money owed</strong>
            <span className="ao-muted">1 organiser · sales paused until paid back</span>
          </span>
          <span className="ao-chip hold">GH¢ 6,000.00</span>
        </Link>
        <Link className="ao-linkrow" href="/admin/rules">
          <span>
            <strong>Automatic rules</strong>
            <span className="ao-muted">8 rules on · see what runs by itself</span>
          </span>
          <span className="ao-chip on">On</span>
        </Link>
        <Link className="ao-linkrow" href="/admin/staff">
          <span>
            <strong>Staff and roles</strong>
            <span className="ao-muted">just you (owner) · support role later</span>
          </span>
          <span className="ao-muted">1</span>
        </Link>
        <Link className="ao-linkrow" href="/admin/users">
          <span>
            <strong>Users</strong>
            <span className="ao-muted">Search buyers and organisers</span>
          </span>
          <span aria-hidden="true">›</span>
        </Link>
        <Link className="ao-linkrow" href="/admin/audit-log">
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
        <p className="ao-note">
          <Link href="/admin/sales-holds">Sales holds</Link>
          {" · "}
          <Link href="/admin/flagged-events">Flagged events</Link>
          {" · "}
          <Link href="/admin/refund-stops">Refunds waiting</Link>
        </p>
        <h2>Paystack refunds to retry or check</h2>
        {failed.length === 0 ? (
          <p>None waiting.</p>
        ) : (
          <ul>
            {failed.map((job) => (
              <li key={job.reference}>
                {job.reference} · {formatCedis(job.amountPesewas)} · {job.status} · attempt {job.tries}
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminOpsShell>
  );
}
