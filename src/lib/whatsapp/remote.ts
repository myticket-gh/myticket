import { isLocalPreview } from "@/lib/checkout/memory";
import { checkRateLimit } from "@/lib/rate-limit/check";
import { createServiceClient } from "@/lib/supabase/server";

import { readSessions, rememberInbox, writeSession, type WaSession } from "./session";

export type CatalogueTier = {
  id: string;
  name: string;
  pricePesewas: number;
  admitsCount: number;
  remaining: number;
};

export type CatalogueEvent = {
  id: string;
  slug: string;
  title: string;
  whatsappSales: boolean;
  status: string;
  tiers: CatalogueTier[];
};

function service() {
  if (isLocalPreview()) return null;
  return createServiceClient();
}

/** Local preview remembers the message id in memory. Otherwise the inbox table dedupes it. */
export async function acceptWhatsappInbox(messageId: string, payload: Record<string, unknown>): Promise<"new" | "replay"> {
  const supabase = service();
  if (!supabase) return rememberInbox(messageId);
  const { error } = await supabase.from("inbox_events").insert({
    provider: "whatsapp",
    provider_event_id: messageId,
    payload,
    status: "received",
  });
  if (error?.code === "23505") return "replay";
  if (error) throw new Error("inbox");
  return "new";
}

/** Twenty inbound messages per phone per 10 minutes. Remote uses the rate_limits table. */
export async function whatsappRateOk(phone: string): Promise<boolean> {
  const supabase = service();
  if (!supabase) return true;
  try {
    const result = await checkRateLimit(supabase, {
      key: `whatsapp:${phone}`,
      action: "inbound",
      limit: 20,
      windowSeconds: 10 * 60,
    });
    return result.ok;
  } catch {
    return false;
  }
}

export async function loadWhatsappSession(phone: string): Promise<WaSession | null> {
  const local = readSessions().find((session) => session.phone === phone) ?? null;
  const supabase = service();
  if (!supabase) return local;
  const { data, error } = await supabase.from("whatsapp_sessions").select("state").eq("phone", phone).maybeSingle();
  if (error || !data || typeof data.state !== "object" || !data.state) return local;
  return data.state as WaSession;
}

export async function saveWhatsappSession(session: WaSession) {
  writeSession(session);
  const supabase = service();
  if (!supabase) return;
  await supabase.from("whatsapp_sessions").upsert({
    phone: session.phone,
    state: session,
    updated_at: new Date().toISOString(),
  });
}

export async function sessionByReference(reference: string): Promise<WaSession | null> {
  const local = readSessions().find((session) => session.reference === reference && !session.stopped) ?? null;
  if (local) return local;
  const supabase = service();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("whatsapp_sessions")
    .select("state")
    .filter("state->>reference", "eq", reference)
    .maybeSingle();
  if (error || !data || typeof data.state !== "object" || !data.state) return null;
  const session = data.state as WaSession;
  return session.stopped ? null : session;
}

/** Null means "use the local example events". An array is the database catalogue. */
export async function loadWhatsappCatalogue(): Promise<CatalogueEvent[] | null> {
  const supabase = service();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("whatsapp_catalogue");
  if (error || !Array.isArray(data)) return [];
  return data.flatMap(mapEvent);
}

export async function persistWhatsappOutbox(item: { reference: string; to: string; body: string; template: string }) {
  const supabase = service();
  if (!supabase) return;
  await supabase.from("outbox_messages").insert({
    channel: "whatsapp",
    template_id: item.template,
    payload: { reference: item.reference, to: item.to, body: item.body },
    status: "pending",
  });
}

export async function deliverRemoteWhatsappOutbox(send: (to: string, body: string) => Promise<boolean>) {
  const supabase = service();
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from("outbox_messages")
      .select("id, payload")
      .eq("channel", "whatsapp")
      .eq("status", "pending")
      .limit(20);
    if (error || !Array.isArray(data)) return;
    for (const row of data) {
      const payload = row.payload as { to?: unknown; body?: unknown } | null;
      const to = typeof payload?.to === "string" ? payload.to : "";
      const body = typeof payload?.body === "string" ? payload.body : "";
      if (!to || !body) continue;
      if (!(await send(to, body))) continue;
      await supabase.from("outbox_messages").update({ status: "sent" }).eq("id", row.id);
    }
  } catch {
    /* A send problem must not fail the rest of the minute worker. */
  }
}

function mapEvent(value: unknown): CatalogueEvent[] {
  if (!value || typeof value !== "object") return [];
  const row = value as Record<string, unknown>;
  if (typeof row.slug !== "string" || typeof row.id !== "string") return [];
  const tiers = Array.isArray(row.tiers) ? row.tiers.flatMap(mapTier) : [];
  return [
    {
      id: row.id,
      slug: row.slug,
      title: typeof row.title === "string" ? row.title : "Event",
      whatsappSales: row.whatsapp_sales !== false,
      status: typeof row.status === "string" ? row.status : "published",
      tiers,
    },
  ];
}

function mapTier(value: unknown): CatalogueTier[] {
  if (!value || typeof value !== "object") return [];
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string") return [];
  return [
    {
      id: row.id,
      name: row.name,
      pricePesewas: Number(row.price_pesewas ?? 0),
      admitsCount: Number(row.admits_count ?? 1),
      remaining: Number(row.remaining ?? 0),
    },
  ];
}
