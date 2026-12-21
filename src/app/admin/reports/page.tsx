import Link from "next/link";

import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { createClient } from "@/lib/supabase/server";

type ReportRow = {
  id: string;
  report_type: string;
  event_id: string;
  event_title: string;
  created_at: string;
  details: string;
  contact: string | null;
  status: string;
};

const TYPE_LABEL: Record<string, string> = {
  scam: "Scam",
  pay_outside: "Pay outside the app",
  didnt_happen: "Didn't happen",
  unsafe: "Unsafe or illegal",
  copied: "Copied or fake organiser",
  other: "Something else",
};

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

async function loadReports(): Promise<{ ok: true; rows: ReportRow[] } | { ok: false }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("list_event_reports");
    if (error || !data || typeof data !== "object") return { ok: false };
    const body = data as { ok?: boolean; reports?: ReportRow[] };
    if (!body.ok || !Array.isArray(body.reports)) return { ok: false };
    return { ok: true, rows: body.reports };
  } catch {
    return { ok: false };
  }
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Accra",
  }).format(date);
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string }>;
}) {
  const query = await searchParams;
  const message = notice(query.done);
  const loaded = await loadReports();
  const rows = loaded.ok ? loaded.rows : [];
  const openCount = rows.filter((row) => row.status === "open").length;
  return (
    <AdminOpsShell screen="reports" preview={false} url="admin.myticket.gh/reports">
      <AdminOpsHead title="Reported events" back="/admin" />
      <div className="ao-tabs" role="tablist" aria-label="Report queues">
        <span className="ao-tab is-on">Reports · {openCount}</span>
        <Link className="ao-tab" href="/admin/flagged-events">
          New events flagged
        </Link>
      </div>
      <p className="ao-muted">Open reports are listed first. Closing or dismissing one needs your authenticator app and a written reason.</p>
      {message ? <p role="status">{message}</p> : null}
      {loaded.ok ? (rows.length === 0 ? <p>No reports yet.</p> : null) : <p role="alert">Reports did not load. Try again.</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {rows.map((row) => (
          <li key={row.id} className="ao-card">
            <p>
              <strong>{TYPE_LABEL[row.report_type] ?? row.report_type}</strong>
              {" · "}
              {row.event_title}
              {" · "}
              {when(row.created_at)}
              {" · "}
              {row.status}
            </p>
            <p style={{ overflowWrap: "anywhere" }}>{row.details}</p>
            {row.contact ? <p style={{ overflowWrap: "anywhere" }}>Contact: {row.contact}</p> : null}
            {row.status === "open" ? (
              <>
                <form action="/api/admin/reports" method="post">
                  <input type="hidden" name="action" value="close" />
                  <input type="hidden" name="report_id" value={row.id} />
                  <div style={fieldStyle}>
                    <label htmlFor={`report-close-reason-${row.id}`}>Reason for closing this report</label>
                    <textarea id={`report-close-reason-${row.id}`} name="reason" required style={controlStyle} />
                  </div>
                  <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
                    Close report
                  </button>
                </form>
                <form action="/api/admin/reports" method="post">
                  <input type="hidden" name="action" value="dismiss" />
                  <input type="hidden" name="report_id" value={row.id} />
                  <div style={fieldStyle}>
                    <label htmlFor={`report-dismiss-reason-${row.id}`}>Reason for dismissing this report</label>
                    <textarea id={`report-dismiss-reason-${row.id}`} name="reason" required style={controlStyle} />
                  </div>
                  <button type="submit" style={{ ...controlStyle, marginTop: 8, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
                    Dismiss report
                  </button>
                </form>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="ao-note">
        Automatic: the first scam report from a ticket holder held payouts and blocked Featured; 3 reports in 24 hours also
        pause sales. Freezing stops sales and payouts. Buyers are refunded the ticket price if the event is cancelled.
      </p>
    </AdminOpsShell>
  );
}
