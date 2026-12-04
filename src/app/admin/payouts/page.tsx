import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import { getPaystackTransferLimits } from "@/lib/payments/paystack-transfer-limits";
import { loadPayoutSnapshot, type PayoutTransferRow } from "@/lib/admin/payout-controls";

export const dynamic = "force-dynamic";

const fieldStyle = { display: "grid", gap: 8, margin: "16px 0" } as const;
const controlStyle = {
  width: "100%",
  minHeight: 44,
  boxSizing: "border-box" as const,
  background: "var(--surface)",
  color: "var(--ink)",
  border: "1px solid var(--field-border)",
  borderRadius: 8,
  padding: 8,
  fontSize: 16,
};
const buttonStyle = {
  minHeight: 44,
  width: "100%",
  background: "var(--btn-bg)",
  color: "var(--btn-fg)",
  border: 0,
  borderRadius: 8,
  fontWeight: 700,
} as const;

function money(pesewas: number | null | undefined): string {
  return formatCedis(pesewas ?? 0);
}

function rows(items: PayoutTransferRow[] | undefined, status: string): PayoutTransferRow[] {
  return (items ?? []).filter((row) => row.status === status);
}

export default async function AdminPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string }>;
}) {
  const query = await searchParams;
  const snapshot = await loadPayoutSnapshot();
  const limits = getPaystackTransferLimits();
  const transfers = snapshot?.transfers ?? [];
  const notice =
    query.done === "sent"
      ? "Release hold used the same send as the job."
      : query.done === "none"
        ? "Nothing was sent."
        : query.done === "unavailable"
        ? "Payout tools need a signed-in owner session."
        : query.done === "forbidden"
          ? "Only the owner can change payout holds."
          : query.done === "reason_required"
            ? "A written reason is required."
            : query.done === "frozen"
              ? "Payouts are frozen."
              : query.done === "unfrozen"
                ? "That freeze is lifted."
                : query.done === "failed"
                  ? "That payout change did not save."
                  : null;
  return (
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%" }}>
      <p>
        <Link href="/admin" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Admin
        </Link>
      </p>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Payouts and holds</h1>
      <p className="muted">
        Waiting, scheduled, held for review, paid, and flagged payouts. Release hold does not take a new recipient.
      </p>
      {notice ? (
        <p role="status">{notice}</p>
      ) : null}
      {snapshot?.ok === false ? <p role="alert">Only the owner can see payouts after the authenticator step.</p> : null}
      <p>
        Today&apos;s transfer use {money(snapshot?.sent_today_pesewas)} of {money(limits.dailyMaxPesowas)}.
      </p>
      <section>
        <h2>Waiting</h2>
        <PayoutList rows={rows(transfers, "pending")} empty="Nothing waiting." />
      </section>
      <section>
        <h2>Scheduled</h2>
        <PayoutList rows={rows(transfers, "scheduled")} empty="Nothing scheduled." />
      </section>
      <section>
        <h2>Held for review</h2>
        {(snapshot?.in_review ?? []).length === 0 && rows(transfers, "needs_attention").length === 0 ? (
          <p>Nothing held for review.</p>
        ) : (
          <ul>
            {(snapshot?.in_review ?? []).map((row) => (
              <li key={`${row.event_id}-${row.amount_pesewas}`}>
                {row.organizer ?? "Organiser"} · {money(row.amount_pesewas)} · in review
              </li>
            ))}
            {rows(transfers, "needs_attention").map((row) => (
              <li key={row.reference ?? row.organizer}>
                {row.organizer ?? "Organiser"} · {row.reference} · {money(row.amount_pesewas)}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2>Paid</h2>
        <PayoutList rows={rows(transfers, "sent")} empty="Nothing paid." />
      </section>
      <section>
        <h2>Flagged</h2>
        <PayoutList rows={rows(transfers, "blocked")} empty="Nothing flagged." />
      </section>
      {snapshot?.ok ? (
        <>
          <form action="/api/admin/payout-freeze" method="post" style={fieldStyle}>
            <input type="hidden" name="action" value="freeze" />
            <label htmlFor="freeze-organiser">Organiser</label>
            <input id="freeze-organiser" name="organizer_id" required autoComplete="off" style={controlStyle} />
            <label htmlFor="freeze-event">Event, if this freeze is for one event</label>
            <input id="freeze-event" name="event_id" autoComplete="off" style={controlStyle} />
            <label htmlFor="freeze-reason">Reason</label>
            <textarea id="freeze-reason" name="reason" required style={controlStyle} />
            <button type="submit" style={buttonStyle}>
              Freeze
            </button>
          </form>
          <form action="/api/admin/payout-freeze" method="post" style={fieldStyle}>
            <input type="hidden" name="action" value="unfreeze" />
            <label htmlFor="unfreeze-organiser">Organiser</label>
            <input id="unfreeze-organiser" name="organizer_id" required autoComplete="off" style={controlStyle} />
            <label htmlFor="unfreeze-event">Event, if you are lifting one event</label>
            <input id="unfreeze-event" name="event_id" autoComplete="off" style={controlStyle} />
            <label htmlFor="unfreeze-reason">Reason</label>
            <textarea id="unfreeze-reason" name="reason" required style={controlStyle} />
            <button type="submit" style={buttonStyle}>
              Unfreeze
            </button>
          </form>
          <form action="/api/admin/payout-release" method="post" style={fieldStyle}>
            <label htmlFor="release-reason">Reason</label>
            <textarea id="release-reason" name="reason" required style={controlStyle} />
            <button type="submit" style={buttonStyle}>
              Release hold
            </button>
          </form>
        </>
      ) : null}
    </main>
  );
}

function PayoutList({ rows: items, empty }: { rows: PayoutTransferRow[]; empty: string }) {
  if (items.length === 0) return <p>{empty}</p>;
  return (
    <ul>
      {items.map((row) => (
        <li key={row.reference ?? `${row.organizer}-${row.amount_pesewas}`}>
          {row.organizer ?? "Organiser"} · {row.reference} · {money(row.amount_pesewas)}
        </li>
      ))}
    </ul>
  );
}
