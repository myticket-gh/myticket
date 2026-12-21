import Link from "next/link";

import { listFailedRefunds } from "@/lib/payments/refund-retry";
import { formatCedis } from "@/lib/fees/quote";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const failed = await listFailedRefunds().catch(() => []);
  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Admin</h1>
      <p className="muted">
        Internal tools. You must complete admin second step (authenticator app / TOTP, aal2) after
        sign-in. Passkeys ship in a later slice.
      </p>
      <p className="muted" style={{ fontSize: 14 }}>
        Email and WhatsApp codes never work for admin.
      </p>
      <p>
        <Link href="/admin/verifications">Verify organisers</Link>
      </p>
      <p>
        <Link href="/admin/flagged-events">Flagged events</Link>
      </p>
      <p>
        <Link href="/admin/refund-stops">Refunds and disputes</Link>
      </p>
      <p>
        <Link href="/admin/featured">Featured slots</Link>
      </p>
      <p>
        <Link href="/admin/users">Users</Link>
      </p>
      <p>
        <Link href="/admin/audit-log">Audit log</Link>
      </p>
      <p>
        <Link href="/admin/staff">Staff and roles</Link>
      </p>
      <p>
        <Link href="/admin/debts">Money owed</Link>
      </p>
      <p>
        <Link href="/admin/limits">Limit requests</Link>
      </p>
      <p>
        <Link href="/admin/payouts" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Payouts and holds
        </Link>
      </p>
      <p>
        <Link href="/admin/rules" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Automatic rules
        </Link>
      </p>
      <p>
        <Link href="/admin/reports" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Event reports
        </Link>
      </p>
      <p>
        <Link href="/admin/sales-holds" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Sales holds
        </Link>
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
    </main>
  );
}