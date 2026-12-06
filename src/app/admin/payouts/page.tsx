import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import { getPaystackTransferLimits } from "@/lib/payments/paystack-transfer-limits";
import {
  loadPayoutSnapshot,
  type PayoutFreezeRow,
  type PayoutTransferRow,
} from "@/lib/admin/payout-controls";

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

type PayoutSubject = {
  organizer_id?: string | null;
  organizer?: string | null;
  event_id?: string | null;
  event_title?: string | null;
};

type FreezeControl = {
  action: "freeze" | "unfreeze";
  label: string;
  organizerId: string;
  eventId: string | null;
};

function money(pesewas: number | null | undefined): string {
  return formatCedis(pesewas ?? 0);
}

function rows(items: PayoutTransferRow[] | undefined, status: string): PayoutTransferRow[] {
  return (items ?? []).filter((row) => row.status === status);
}

function organiserFrozen(freezes: PayoutFreezeRow[], organizerId: string): boolean {
  return freezes.some((freeze) => freeze.organizer_id === organizerId && !freeze.event_id);
}

function eventFrozen(freezes: PayoutFreezeRow[], eventId: string): boolean {
  return freezes.some((freeze) => freeze.event_id === eventId);
}

function controlsFor(row: PayoutSubject, freezes: PayoutFreezeRow[]): FreezeControl[] {
  if (!row.organizer_id) return [];
  const name = row.organizer ?? "Organiser";
  const organiserOpen = organiserFrozen(freezes, row.organizer_id);
  const controls: FreezeControl[] = [
    {
      action: organiserOpen ? "unfreeze" : "freeze",
      label: `${organiserOpen ? "Unfreeze" : "Freeze"} organiser ${name}`,
      organizerId: row.organizer_id,
      eventId: null,
    },
  ];
  if (row.event_id) {
    const open = eventFrozen(freezes, row.event_id);
    const title = row.event_title ?? "this event";
    controls.push({
      action: open ? "unfreeze" : "freeze",
      label: `${open ? "Unfreeze" : "Freeze"} event ${title}`,
      organizerId: row.organizer_id,
      eventId: row.event_id,
    });
  }
  return controls;
}

function orphanFreezes(freezes: PayoutFreezeRow[], subjects: PayoutSubject[]): PayoutFreezeRow[] {
  return freezes.filter((freeze) => {
    if (!freeze.organizer_id) return false;
    if (freeze.event_id) return !subjects.some((row) => row.event_id === freeze.event_id);
    return !subjects.some((row) => row.organizer_id === freeze.organizer_id);
  });
}

function FreezeForm({ control, reasonKey }: { control: FreezeControl; reasonKey: string }) {
  const reasonId = `payout-reason-${reasonKey}`;
  return (
    <form action="/api/admin/payout-freeze" method="post" style={fieldStyle}>
      <input type="hidden" name="action" value={control.action} />
      <input type="hidden" name="organizer_id" value={control.organizerId} />
      {control.eventId ? <input type="hidden" name="event_id" value={control.eventId} /> : null}
      <label htmlFor={reasonId}>Reason</label>
      <textarea id={reasonId} name="reason" required style={controlStyle} />
      <button type="submit" className={control.action === "freeze" ? "btn btn-secondary" : "btn btn-quiet"}>
        {control.label}
      </button>
    </form>
  );
}

function RowControls({
  row,
  freezes,
  reasonKey,
}: {
  row: PayoutSubject;
  freezes: PayoutFreezeRow[];
  reasonKey: string;
}) {
  return (
    <>
      {controlsFor(row, freezes).map((control) => (
        <FreezeForm
          key={`${control.action}-${control.eventId ?? "organiser"}`}
          control={control}
          reasonKey={`${reasonKey}-${control.eventId ? "event" : "organiser"}`}
        />
      ))}
    </>
  );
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
  const freezes = snapshot?.freezes ?? [];
  const review = snapshot?.in_review ?? [];
  const canFreeze = snapshot?.ok === true;
  const subjects: PayoutSubject[] = [...transfers, ...review];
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
        Today&apos;s transfers: {money(snapshot?.sent_today_pesewas)} of {money(limits.dailyMaxPesowas)}.
      </p>
      <section>
        <h2>Waiting</h2>
        <PayoutList rows={rows(transfers, "pending")} empty="Nothing waiting." freezes={freezes} controls={canFreeze} listKey="waiting" />
      </section>
      <section>
        <h2>Scheduled</h2>
        <PayoutList rows={rows(transfers, "scheduled")} empty="Nothing scheduled." freezes={freezes} controls={canFreeze} listKey="scheduled" />
      </section>
      <section>
        <h2>Held for review</h2>
        {review.length === 0 && rows(transfers, "needs_attention").length === 0 ? (
          <p>Nothing held for review.</p>
        ) : (
          <ul>
            {review.map((row, index) => (
              <li key={`${row.organizer ?? "review"}-${row.amount_pesewas}-${index}`}>
                {row.organizer ?? "Organiser"} · {money(row.amount_pesewas)} · in review
                {canFreeze ? <RowControls row={row} freezes={freezes} reasonKey={`review-${index}`} /> : null}
              </li>
            ))}
            {rows(transfers, "needs_attention").map((row, index) => (
              <li key={row.reference ?? `${row.organizer}-${index}`}>
                {row.organizer ?? "Organiser"} · {row.reference} · {money(row.amount_pesewas)}
                {canFreeze ? <RowControls row={row} freezes={freezes} reasonKey={`attention-${index}`} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2>Paid</h2>
        <PayoutList rows={rows(transfers, "sent")} empty="Nothing paid." freezes={freezes} controls={canFreeze} listKey="paid" />
      </section>
      <section>
        <h2>Flagged</h2>
        <PayoutList rows={rows(transfers, "blocked")} empty="Nothing flagged." freezes={freezes} controls={canFreeze} listKey="flagged" />
      </section>
      {canFreeze ? (
        <>
          <OpenFreezes freezes={orphanFreezes(freezes, subjects)} />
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

function OpenFreezes({ freezes }: { freezes: PayoutFreezeRow[] }) {
  if (freezes.length === 0) return null;
  return (
    <section>
      <h2>Open freezes</h2>
      <ul>
        {freezes.map((freeze, index) => {
          const control: FreezeControl = freeze.event_id
            ? {
                action: "unfreeze",
                label: `Unfreeze event ${freeze.event_title ?? "this event"}`,
                organizerId: freeze.organizer_id ?? "",
                eventId: freeze.event_id,
              }
            : {
                action: "unfreeze",
                label: `Unfreeze organiser ${freeze.organizer ?? "Organiser"}`,
                organizerId: freeze.organizer_id ?? "",
                eventId: null,
              };
          return (
            <li key={`${freeze.organizer ?? "freeze"}-${freeze.event_title ?? "organiser"}-${index}`}>
              {freeze.event_id ? freeze.event_title ?? "Event" : freeze.organizer ?? "Organiser"}
              <FreezeForm control={control} reasonKey={`open-${index}`} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PayoutList({
  rows: items,
  empty,
  freezes,
  controls,
  listKey,
}: {
  rows: PayoutTransferRow[];
  empty: string;
  freezes: PayoutFreezeRow[];
  controls: boolean;
  listKey: string;
}) {
  if (items.length === 0) return <p>{empty}</p>;
  return (
    <ul>
      {items.map((row, index) => (
        <li key={row.reference ?? `${row.organizer}-${row.amount_pesewas}-${index}`}>
          {row.organizer ?? "Organiser"} · {row.reference} · {money(row.amount_pesewas)}
          {controls ? <RowControls row={row} freezes={freezes} reasonKey={`${listKey}-${index}`} /> : null}
        </li>
      ))}
    </ul>
  );
}
