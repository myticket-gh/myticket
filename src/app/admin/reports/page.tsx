import Link from "next/link";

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
  return (
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", background: "var(--surface)", color: "var(--ink)" }}>
      <p>
        <Link href="/admin" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
          Admin
        </Link>
      </p>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Event reports</h1>
      <p className="muted">Open reports are listed first. Closing or dismissing one needs your authenticator app and a written reason.</p>
      {message ? <p role="status">{message}</p> : null}
      {loaded.ok ? (loaded.rows.length === 0 ? <p>No reports yet.</p> : null) : <p role="alert">Reports did not load. Try again.</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {(loaded.ok ? loaded.rows : []).map((row) => (
          <li key={row.id} style={{ borderTop: "1px solid var(--field-border)", padding: "16px 0" }}>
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
    </main>
  );
}
