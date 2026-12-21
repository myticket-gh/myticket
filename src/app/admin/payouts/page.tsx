import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { formatCedis } from "@/lib/fees/quote";
import { getPaystackTransferLimits } from "@/lib/payments/paystack-transfer-limits";
import {
  loadPaystackBalance,
  loadPayoutSnapshot,
  loadRefundAttention,
  type PaystackBalanceView,
  type PayoutFreezeRow,
  type PayoutTransferRow,
  type RefundAttention,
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

function systemPause(freezes: PayoutFreezeRow[], eventId: string | null | undefined): boolean {
  if (!eventId) return false;
  return freezes.some((freeze) => freeze.event_id === eventId && freeze.source === "system");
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
      <label htmlFor={reasonId}>{`Reason for ${control.action === "freeze" ? "freezing" : "unfreezing"} ${control.label.replace(/^(Freeze|Unfreeze) /, "")}`}</label>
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
      {systemPause(freezes, row.event_id) ? (
        <p style={{ overflowWrap: "anywhere", margin: "8px 0" }}>Paused automatically: daily report limit reached</p>
      ) : null}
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
  const refunds = await loadRefundAttention();
  const balance = await loadPaystackBalance();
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
            : query.done === "mfa_required"
              ? "Use your authenticator app, then try again."
              : query.done === "name_required"
                ? "Your display name has to be filled in before you record this check."
                : query.done === "name_checked"
                  ? "The name check is recorded. No money was sent."
                  : query.done === "frozen"
              ? "Payouts are frozen."
              : query.done === "unfrozen"
                ? "That freeze is lifted."
                : query.done === "failed"
                  ? "That payout change did not save."
                  : query.done === "link_sent"
                    ? "A details link is queued. Nothing is emailed until mail is connected."
                    : query.done === "link_already"
                      ? "A details link is already waiting for that refund."
                      : query.done === "details_approved"
                        ? "Those details are approved. No money was sent."
                        : query.done === "details_rejected"
                          ? "Those details were rejected. No money was sent."
                          : null;
  return (
    <AdminOpsShell screen="payouts" preview={false} url="admin.myticket.gh/payouts">
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%" }}>
      <AdminOpsHead title="Payouts" back="/admin" />
      <p className="ao-muted">Payouts and holds</p>
      <p className="muted">
        Waiting, scheduled, held for review, paid, and flagged payouts. Release hold does not take a new recipient.
      </p>
      {notice ? (
        <p id="admin-payout-notice" role="status">{notice}</p>
      ) : null}
      {snapshot?.ok === false ? <p role="alert">Only the owner can see payouts after the authenticator step.</p> : null}
      <p>
        Today&apos;s transfers: {money(snapshot?.sent_today_pesewas)} of {money(limits.dailyMaxPesowas)}.
      </p>
      <BalanceBanner view={balance} />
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
          <NameCheckForm
            describedBy={
              query.done === "reason_required" ||
              query.done === "mfa_required" ||
              query.done === "forbidden" ||
              query.done === "name_required"
                ? "admin-payout-notice"
                : undefined
            }
            organisers={organisersForNameCheck(subjects, freezes)}
          />
          <RefundDetails refunds={refunds} />
          <form action="/api/admin/payout-release" method="post" style={fieldStyle}>
            <label htmlFor="release-reason">Reason for releasing the hold</label>
            <textarea id="release-reason" name="reason" required style={controlStyle} />
            <button type="submit" style={buttonStyle}>
              Release hold
            </button>
          </form>
        </>
      ) : null}
    </main>
    </AdminOpsShell>
  );
}

function BalanceBanner({ view }: { view: PaystackBalanceView | null }) {
  if (!view?.ok || !view.state || view.state === "none") return null;
  const balance = money(view.balance_pesewas);
  const held = money(view.held_pesewas);
  const open = money(view.open_refund_pesewas);
  if (view.state === "failed") {
    return <p role="status">The Paystack balance check failed today.</p>;
  }
  if (view.state === "low") {
    return (
      <section role="alert" style={{ background: "var(--note-danger)", color: "var(--danger)", borderRadius: 8, padding: 12 }}>
        <p style={{ margin: 0 }}>
          Paystack balance is low. Balance {balance}. Held for organisers {held}. Open refunds {open}.
        </p>
      </section>
    );
  }
  if (view.state === "unknown" || view.state === "stale") {
    return (
      <p role="status">
        {view.state === "stale"
          ? "The Paystack balance check is stale. The last good check is older than 26 hours."
          : "Paystack balance is unknown."}
      </p>
    );
  }
  return (
    <p role="status">
      Paystack balance is fine. Balance {balance}. Held for organisers {held}. Open refunds {open}.
    </p>
  );
}

function RefundDetails({ refunds }: { refunds: RefundAttention | null }) {
  const waiting = refunds?.ok ? (refunds.refunds ?? []) : [];
  const submitted = refunds?.ok ? (refunds.submissions ?? []) : [];
  if (waiting.length === 0 && submitted.length === 0) return null;
  return (
    <section>
      <h2>Refunds that need a new number</h2>
      <p>
        The name entered on the form is compared with the name on the order. Approving records that check. It does not send money.
      </p>
      {waiting.map((row, index) => (
        <article key={`refund-${index}`}>
          <p>
            <strong>{row.event_title ?? "Event"}</strong>
            {" · "}
            {row.buyer_name ?? "Buyer"}
            {" · "}
            {money(row.amount_pesewas)}
          </p>
          {row.link === "live" ? (
            <p>A details link is already waiting.</p>
          ) : (
            <form action="/api/admin/refund-details-link" method="post" style={fieldStyle}>
              <input type="hidden" name="refund_id" value={row.refund_id} />
              <label htmlFor={`refund-link-reason-${index}`}>
                {`Reason for sending a details link to ${row.buyer_name ?? "the buyer"}`}
              </label>
              <textarea id={`refund-link-reason-${index}`} name="reason" required maxLength={500} style={controlStyle} />
              <button type="submit" className="btn btn-secondary">
                Send details link
              </button>
            </form>
          )}
        </article>
      ))}
      {submitted.map((row, index) => (
        <article key={`submission-${index}`}>
          <p>
            {networkLabel(row.network)}
            {" · "}
            {row.phone_masked ?? "•••"}
            {" · "}
            {money(row.amount_pesewas)}
          </p>
          <p>
            Entered name {row.account_name ?? "—"}. Order name {row.order_name ?? "—"}.{" "}
            {row.name_matches ? "Name matches the order." : "Name does not match the order."}
          </p>
          <DecisionForm index={index} submissionId={row.submission_id} decision="approve" label="Approve" />
          <DecisionForm index={index} submissionId={row.submission_id} decision="reject" label="Reject" />
        </article>
      ))}
    </section>
  );
}

function DecisionForm({
  index,
  submissionId,
  decision,
  label,
}: {
  index: number;
  submissionId: string;
  decision: "approve" | "reject";
  label: string;
}) {
  const field = `refund-${decision}-reason-${index}`;
  return (
    <form action="/api/admin/refund-details-decision" method="post" style={fieldStyle}>
      <input type="hidden" name="submission_id" value={submissionId} />
      <input type="hidden" name="decision" value={decision} />
      <label htmlFor={field}>{`Reason to ${label.toLowerCase()} these refund details`}</label>
      <textarea id={field} name="reason" required maxLength={500} style={controlStyle} />
      <button type="submit" className={decision === "approve" ? "btn btn-primary" : "btn btn-secondary"}>
        {label}
      </button>
    </form>
  );
}

function networkLabel(code: string | null): string {
  if (code === "mtn") return "MTN";
  if (code === "telecel") return "Telecel";
  if (code === "at") return "AT";
  return "Network";
}

function organisersForNameCheck(
  subjects: PayoutSubject[],
  freezes: PayoutFreezeRow[],
): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const row of subjects) {
    if (!row.organizer_id || seen.has(row.organizer_id)) continue;
    seen.set(row.organizer_id, row.organizer?.trim() || "Organiser");
  }
  for (const freeze of freezes) {
    if (!freeze.organizer_id || seen.has(freeze.organizer_id)) continue;
    seen.set(freeze.organizer_id, freeze.organizer?.trim() || "Organiser");
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }));
}

function NameCheckForm({
  describedBy,
  organisers,
}: {
  describedBy?: string;
  organisers: { id: string; name: string }[];
}) {
  if (organisers.length === 0) {
    return (
      <section>
        <h2>Ghana Card name check</h2>
        <p>No organiser is listed here yet.</p>
      </section>
    );
  }
  return (
    <section>
      <h2>Ghana Card name check</h2>
      <p className="muted">
        Records who checked the organiser name. It does not store a card photo.
      </p>
      <form action="/api/admin/name-check" method="post" style={fieldStyle}>
        <label htmlFor="name-check-organiser">Organiser for the Ghana Card name check</label>
        <select
          id="name-check-organiser"
          name="organiser_index"
          required
          aria-describedby={describedBy}
          style={controlStyle}
        >
          {organisers.map((organiser, index) => (
            <option key={organiser.id} value={String(index)}>
              {organiser.name}
            </option>
          ))}
        </select>
        {organisers.map((organiser, index) => (
          <input key={organiser.id} type="hidden" name={`organiser_${index}`} value={organiser.id} />
        ))}
        <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0, width: "100%" }}>
          <legend>Does the name match?</legend>
          <label htmlFor="name-check-matches">The name matches</label>
          <input
            id="name-check-matches"
            type="radio"
            name="name_matches"
            value="yes"
            required
            style={{ minHeight: 44, minWidth: 44 }}
          />
          <label htmlFor="name-check-differs">The name does not match</label>
          <input
            id="name-check-differs"
            type="radio"
            name="name_matches"
            value="no"
            style={{ minHeight: 44, minWidth: 44 }}
          />
        </fieldset>
        <label htmlFor="name-check-reason">Reason for recording the name check</label>
        <textarea
          id="name-check-reason"
          name="reason"
          required
          aria-describedby={describedBy}
          style={controlStyle}
        />
        <button type="submit" style={buttonStyle}>
          Record the name check
        </button>
      </form>
    </section>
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
              {freeze.source === "system" ? (
                <p style={{ overflowWrap: "anywhere", margin: "8px 0" }}>
                  Paused automatically: daily report limit reached
                </p>
              ) : null}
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
