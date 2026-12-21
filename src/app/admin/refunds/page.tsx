import Link from "next/link";

import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { formatCedis } from "@/lib/fees/quote";
import { listFailedRefunds } from "@/lib/payments/refund-retry";
import { loadRefundAttention } from "@/lib/admin/payout-controls";

export const dynamic = "force-dynamic";

export default async function AdminRefundsPage() {
  const failed = await listFailedRefunds().catch(() => []);
  const attention = await loadRefundAttention();
  const waiting = attention?.ok ? (attention.refunds ?? []) : [];
  return (
    <AdminOpsShell screen="refunds" preview={false} url="admin.myticket.gh/refunds">
      <AdminOpsHead title="Refunds and disputes" back="/admin" />
      <div className="ao-tabs" role="tablist" aria-label="Refund queues">
        <span className="ao-tab is-on">Open · {waiting.length}</span>
        <Link className="ao-tab" href="/admin/refund-stops">
          Waiting for you
        </Link>
        <span className="ao-tab">Failed refunds · {failed.length}</span>
        <span className="ao-tab">Closed</span>
      </div>
      {waiting.map((row, index) => (
        <div className="ao-row" key={`wait-${index}`}>
          <span>
            <strong>{row.event_title ?? "Refund"}</strong>
            <span className="ao-muted">
              {row.buyer_name ?? "Buyer"} · {formatCedis(row.amount_pesewas ?? 0)}
            </span>
          </span>
          <span className="ao-chip hold">Waiting</span>
        </div>
      ))}
      {failed.map((job) => (
        <div className="ao-row" key={job.reference}>
          <span>
            <strong>Failed refund · {job.reference}</strong>
            <span className="ao-muted">
              {formatCedis(job.amountPesewas)} · {job.status} · attempt {job.tries}
            </span>
          </span>
          <span className="ao-chip hold">Waiting</span>
        </div>
      ))}
      {waiting.length === 0 && failed.length === 0 ? <p>No refunds waiting.</p> : null}
      <p className="ao-note">Ticket price only. Fees are non-refundable. Every action is logged.</p>
    </AdminOpsShell>
  );
}
