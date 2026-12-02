import Link from "next/link";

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
  return (
    <main className="screen">
      <p className="admin-banner">
        <strong>My Ticket</strong>
        <span className="badge">Internal · owner only</span>
      </p>
      <p>
        <Link href="/admin">Admin</Link>
      </p>
      <h1>Limit requests</h1>
      {done ? <p className="note note-ok" role="status">{done}</p> : null}
      {visible.length === 0 ? <p>No requests waiting.</p> : null}
      <ul className="limit-queue">
        {visible.map((row) => (
          <li key={row.id} className="limit-card">
            <h2>
              {row.organiser} · {row.event}
            </h2>
            <p>
              Asks for {formatCedis(row.askedPesewas)} · now {formatCedis(row.currentPesewas)}
              {row.ownerOnly ? " · owner only" : ""}
            </p>
            {row.note ? <p>{row.note}</p> : null}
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
      <p>Raises above GH¢ 10,000 always need the owner. Nothing here is approved automatically.</p>
    </main>
  );
}
