import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { loadLimitAutoRule, loadPayoutSnapshot } from "@/lib/admin/payout-controls";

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

function notice(done: string | undefined): string | null {
  if (done === "saved") return "Saved.";
  if (done === "reason_required") return "A written reason is required.";
  if (done === "mfa_required") return "Use your authenticator app, then try again.";
  if (done === "forbidden") return "Only the owner can change this.";
  if (done === "unavailable") return "Payout tools need a signed-in owner session.";
  if (done === "failed") return "That did not save. Try again.";
  return null;
}

export default async function AdminRulesPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string }>;
}) {
  const query = await searchParams;
  const snapshot = await loadPayoutSnapshot();
  const rule = await loadLimitAutoRule();
  const message = notice(query.done);
  return (
    <AdminOpsShell screen="rules" preview={false} url="myticket.gh/admin">
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%" }}>
      <AdminOpsHead title="Automatic rules" back="/admin" />
      <p className="ao-note">
        These approve, hold or release by themselves. They never refuse, freeze or cancel, and never send money anywhere except an
        organiser&apos;s verified payout account.
      </p>
      <p className="muted">
        Payout release is off until you turn it on. Pause all payouts stops release and sending. Ticket sales stay open.
      </p>
      {message ? <p role="status">{message}</p> : null}
      <p>
        Payout release is {snapshot?.release_enabled ? "on" : "off"}. Payouts are {snapshot?.paused ? "paused" : "not paused"}.
      </p>
      <section>
        <h2>Payout release</h2>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="release_on" />
          <label htmlFor="release-on-reason">Reason for turning payout release on</label>
          <textarea id="release-on-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Turn payout release on
          </button>
        </form>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="release_off" />
          <label htmlFor="release-off-reason">Reason for turning payout release off</label>
          <textarea id="release-off-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Turn payout release off
          </button>
        </form>
      </section>
      <section>
        <h2>Pause all payouts</h2>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="pause" />
          <label htmlFor="pause-reason">Reason for pausing all payouts</label>
          <textarea id="pause-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Pause all payouts
          </button>
        </form>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="unpause" />
          <label htmlFor="unpause-reason">Reason for resuming payouts</label>
          <textarea id="unpause-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Resume payouts
          </button>
        </form>
      </section>
      <section>
        <h2>Automatic limit approval</h2>
        <p className="muted">
          This stays off until you turn it on. It can approve a request up to GH¢10,000 when every check passes. It does not decline a request, and it does not send money.
        </p>
        <p>Automatic limit approval is {rule.enabled ? "on" : "off"}.</p>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="limit_auto_on" />
          <label htmlFor="limit-auto-on-reason">Reason for turning automatic limit approval on</label>
          <textarea id="limit-auto-on-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Turn automatic limit approval on
          </button>
        </form>
        <form action="/api/admin/payout-rules" method="post" style={fieldStyle}>
          <input type="hidden" name="action" value="limit_auto_off" />
          <label htmlFor="limit-auto-off-reason">Reason for turning automatic limit approval off</label>
          <textarea id="limit-auto-off-reason" name="reason" required style={controlStyle} />
          <button type="submit" style={buttonStyle}>
            Turn automatic limit approval off
          </button>
        </form>
      </section>
    </main>
    </AdminOpsShell>
  );
}
