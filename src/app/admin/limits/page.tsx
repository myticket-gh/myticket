import { AdminOpsHead, AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { formatCedis } from "@/lib/fees/quote";
import { isLocalPreview } from "@/lib/checkout/memory";
import { LOCAL_LIMIT_REQUESTS, type LimitRequestRow } from "@/lib/sales/limits";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function loadQueue(): Promise<LimitRequestRow[]> {
  if (isLocalPreview()) return LOCAL_LIMIT_REQUESTS;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("limit_requests")
    .select("id, asked_pesewas, note, event_id, organizer_id, events(title), organizers(display_name, sales_cap_pesewas)")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return Promise.all(
    data.map(async (row) => {
      const event = Array.isArray(row.events) ? row.events[0] : row.events;
      const organiser = Array.isArray(row.organizers) ? row.organizers[0] : row.organizers;
      const asked = Number(row.asked_pesewas);
      const { data: meter } = await supabase.rpc("organizer_limit_meter", {
        p_organizer_id: row.organizer_id,
        p_event_id: row.event_id,
      });
      const measured =
        meter && typeof meter === "object" && "cap_pesewas" in meter
          ? Number((meter as { cap_pesewas?: number }).cap_pesewas)
          : Number.NaN;
      return {
        id: row.id as string,
        organiser: (organiser?.display_name as string) || "Organiser",
        event: (event?.title as string) || "Event",
        askedPesewas: asked,
        currentPesewas: Number.isFinite(measured) ? measured : Number(organiser?.sales_cap_pesewas ?? 300_000),
        note: (row.note as string) || "",
        ownerOnly: asked > 1_000_000,
      };
    }),
  );
}

export default async function AdminLimitsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; id?: string }>;
}) {
  const query = await searchParams;
  const queue = await loadQueue();
  const visible = isLocalPreview() && query.id ? queue.filter((row) => row.id !== query.id) : queue;
  const selected = visible[0];
  const done =
    query.done === "approved"
      ? "Approved. The organiser is told by email."
      : query.done === "declined"
        ? "Declined. The organiser is told by email."
        : query.done === "owner_only"
          ? "Raises above GH¢ 10,000 need the owner."
          : query.done === "not_a_raise"
            ? "That amount is not above the current limit, so nothing changed."
            : query.done === "failed"
              ? "That decision did not save. Try again."
              : null;
  const sticky = selected ? (
    <div className="ao-sticky">
      <form action="/api/admin/limit-request" method="post" style={{ flex: 1 }}>
        <input type="hidden" name="id" value={selected.id} />
        <button className="ao-ghost" type="submit" name="approve" value="false" style={{ width: "100%" }}>
          Decline
        </button>
      </form>
      <form action="/api/admin/limit-request" method="post" style={{ flex: 1 }}>
        <input type="hidden" name="id" value={selected.id} />
        <button className="ao-btn" type="submit" name="approve" value="true" style={{ width: "100%" }}>
          {selected.ownerOnly ? "Approve (owner)" : "Approve"}
        </button>
      </form>
    </div>
  ) : null;
  return (
    <AdminOpsShell screen="limits" preview={false} url="admin.myticket.gh/limits" sticky={sticky}>
      <AdminOpsHead title="Limit requests" back="/admin" />
      {done ? (
        <p className="note note-ok" role="status">
          {done}
        </p>
      ) : null}
      {visible.length === 0 ? <p>No requests waiting.</p> : null}
      <div className="ao-split">
        <div>
          {selected ? (
            <div className="ao-card ao-phone-only">
              <h2>
                {selected.organiser} · {selected.event}
              </h2>
              <p className="ao-muted">
                Asks for {formatCedis(selected.askedPesewas)} · now {formatCedis(selected.currentPesewas)}
                {selected.ownerOnly ? " · owner only" : ""}
              </p>
              {selected.note ? <p>&quot;{selected.note}&quot;</p> : null}
            </div>
          ) : null}
          <p className="ao-note">Raises above GH¢ 10,000.00 always need the owner. When a support role is added, support can only prepare these.</p>
          <ul className="limit-queue" style={{ listStyle: "none", padding: 0 }}>
            {visible.map((row) => (
              <li key={row.id} className="limit-card ao-row">
                <span>
                  <strong>
                    {row.organiser} · {row.event}
                  </strong>
                  <span className="ao-muted">
                    Asks for {formatCedis(row.askedPesewas)} · now {formatCedis(row.currentPesewas)}
                    {row.ownerOnly ? " · owner only" : ""}
                  </span>
                  {row.note ? <span className="ao-muted">{row.note}</span> : null}
                </span>
                <span className={`ao-chip ${row.ownerOnly ? "owner" : "hold"}`}>{row.ownerOnly ? "Owner" : "Waiting"}</span>
                <form className="action-row" action="/api/admin/limit-request" method="post">
                  <input type="hidden" name="id" value={row.id} />
                  <button className="btn btn-quiet" type="submit" name="approve" value="false">
                    Decline
                  </button>
                  <button className="btn btn-primary" type="submit" name="approve" value="true">
                    {row.ownerOnly ? "Approve (owner)" : "Approve"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
        {selected ? (
          <aside className="ao-side">
            <p className="ao-muted">Selected</p>
            <div className="ao-card">
              <strong>
                {selected.organiser} · {selected.event}
              </strong>
              <p className="ao-muted">
                Asks for {formatCedis(selected.askedPesewas)} · now {formatCedis(selected.currentPesewas)}
              </p>
              {selected.note ? <p>&quot;{selected.note}&quot;</p> : null}
            </div>
            <div className="ao-actions" style={{ flexDirection: "column" }}>
              <form action="/api/admin/limit-request" method="post">
                <input type="hidden" name="id" value={selected.id} />
                <button className="ao-ghost" type="submit" name="approve" value="false" style={{ width: "100%" }}>
                  Decline
                </button>
              </form>
              <form action="/api/admin/limit-request" method="post">
                <input type="hidden" name="id" value={selected.id} />
                <button className="ao-btn" type="submit" name="approve" value="true" style={{ width: "100%" }}>
                  {selected.ownerOnly ? "Approve (owner)" : "Approve (owner)"}
                </button>
              </form>
            </div>
          </aside>
        ) : null}
      </div>
    </AdminOpsShell>
  );
}
