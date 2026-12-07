import Link from "next/link";

const fieldStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: 8,
  marginTop: 8,
};

const controlStyle = {
  minHeight: 44,
  width: "100%",
  background: "var(--surface)",
  color: "var(--ink)",
  border: "1px solid var(--field-border)",
  borderRadius: 8,
  padding: "10px 12px",
};

function notice(done: string | undefined): string | null {
  if (done === "saved") return "Saved.";
  if (done === "reason_required") return "A written reason is required.";
  if (done === "mfa_required") return "Use your authenticator app, then try again.";
  if (done === "forbidden") return "Only the owner can change this.";
  if (done === "unavailable") return "Payout tools need a signed-in owner session.";
  if (done === "failed") return "That did not save. Try again.";
  return null;
}

export default async function AdminSalesHoldsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string }>;
}) {
  const query = await searchParams;
  const message = notice(query.done);
  return (
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", background: "var(--surface)", color: "var(--ink)" }}>
      <p>
        <Link href="/admin" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Admin
        </Link>
      </p>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Sales holds</h1>
      <p className="muted">
        A sales hold blocks new checkouts and limit raises for one organiser or one event. It does not freeze payouts.
        Tickets already issued stay valid. Use your authenticator app and a written reason. A payout freeze stays on the payouts page and does not stop ticket sales.
      </p>
      {message ? <p role="status">{message}</p> : null}

      <h2>Organiser</h2>
      <form action="/api/admin/sales-holds" method="post">
        <input type="hidden" name="action" value="set_organiser" />
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-organiser-id">Organiser id to hold</label>
          <input id="sales-hold-organiser-id" name="organizer_id" required style={controlStyle} />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-organiser-set-reason">Reason for holding this organiser</label>
          <textarea id="sales-hold-organiser-set-reason" name="reason" required style={controlStyle} />
        </div>
        <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
          Hold this organiser
        </button>
      </form>
      <form action="/api/admin/sales-holds" method="post">
        <input type="hidden" name="action" value="lift_organiser" />
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-organiser-lift-id">Organiser id to lift</label>
          <input id="sales-hold-organiser-lift-id" name="organizer_id" required style={controlStyle} />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-organiser-lift-reason">Reason for lifting this organiser</label>
          <textarea id="sales-hold-organiser-lift-reason" name="reason" required style={controlStyle} />
        </div>
        <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
          Lift this organiser
        </button>
      </form>

      <h2>Event</h2>
      <form action="/api/admin/sales-holds" method="post">
        <input type="hidden" name="action" value="set_event" />
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-event-id">Event id to hold</label>
          <input id="sales-hold-event-id" name="event_id" required style={controlStyle} />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-event-set-reason">Reason for holding this event</label>
          <textarea id="sales-hold-event-set-reason" name="reason" required style={controlStyle} />
        </div>
        <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
          Hold this event
        </button>
      </form>
      <form action="/api/admin/sales-holds" method="post">
        <input type="hidden" name="action" value="lift_event" />
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-event-lift-id">Event id to lift</label>
          <input id="sales-hold-event-lift-id" name="event_id" required style={controlStyle} />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="sales-hold-event-lift-reason">Reason for lifting this event</label>
          <textarea id="sales-hold-event-lift-reason" name="reason" required style={controlStyle} />
        </div>
        <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
          Lift this event
        </button>
      </form>
    </main>
  );
}
