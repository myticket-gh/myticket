import Link from "next/link";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { listFailedRefunds } from "@/lib/payments/refund-retry";
import { formatCedis } from "@/lib/fees/quote";

export const dynamic = "force-dynamic";

function seedLocalRefundPreview() {
  const jobs = memoryStore().refundRetries;
  if (jobs.length > 0) return;
  jobs.push(
    {
      reference: "rf-preview-failed",
      amountPesewas: 1000,
      reason: "preview",
      status: "failed",
      tries: 2,
      nextTryAt: Date.now(),
    },
    {
      reference: "rf-preview-attention",
      amountPesewas: 1000,
      reason: "preview",
      status: "needs_attention",
      tries: 1,
      nextTryAt: 0,
      lastError: "provider_refund_failed",
    },
  );
}

export default async function AdminHomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const params = await searchParams;
  if (isLocalPreview() && params.preview === "refunds") seedLocalRefundPreview();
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
        <Link href="/admin/limits">Limit requests</Link>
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