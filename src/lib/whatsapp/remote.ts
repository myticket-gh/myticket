import { isLocalPreview } from "@/lib/checkout/memory";
import { checkRateLimit } from "@/lib/rate-limit/check";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceClient } from "@/lib/supabase/server";

import { enqueueNotice, enqueueReplies } from "./outbox";
import { type WaOutbound } from "./outbound";
import { forgetInbox, readSessions, rememberInbox, writeSession, type WaSession } from "./session";
import { WHATSAPP_TEMPLATES } from "./templates";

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
  whatsappCode?: string;
  status: string;
  tiers: CatalogueTier[];
};

function service() {
  if (isLocalPreview()) return null;
  return createServiceClient();
}

const rateNotices = new Set<string>();

export function resetWhatsappRateNotices() {
  rateNotices.clear();
}

type SessionClaim =
  | { ok: true; session: WaSession | null; version: number }
  | { ok: false; error: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

/** Local preview remembers the message id in memory. Otherwise the inbox table dedupes it. */
export async function acceptWhatsappInbox(messageId: string, payload: Record<string, unknown>): Promise<"new" | "replay"> {
  const supabase = service();
  if (!supabase) return rememberInbox(messageId);
  const { error } = await supabase.from("inbox_events").insert({
    provider: "whatsapp",
    provider_event_id: messageId,
    payload: payload as NonNullable<Json>,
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
  const supabase = service();
  if (!supabase) return readSessions().find((session) => session.phone === phone) ?? null;
  const { data, error } = await supabase.from("whatsapp_sessions").select("state").eq("phone", phone).maybeSingle();
  if (error) throw new Error("whatsapp_session_load_failed");
  const state = asRecord(data?.state);
  return state ? (state as WaSession) : null;
}

export async function claimWhatsappSession(phone: string, owner: string): Promise<SessionClaim> {
  const supabase = service();
  if (!supabase) {
    return { ok: true, session: readSessions().find((session) => session.phone === phone) ?? null, version: 0 };
  }
  const { data, error } = await supabase.rpc("claim_whatsapp_session", { p_phone: phone, p_owner: owner });
  if (error) throw new Error("whatsapp_session_claim_failed");
  const row = asRecord(data);
  if (row?.ok !== true) return { ok: false, error: typeof row?.error === "string" ? row.error : "claim_failed" };
  const state = asRecord(row.state);
  return { ok: true, session: state ? (state as WaSession) : null, version: Number(row.version ?? 0) };
}

export async function saveWhatsappSession(session: WaSession, expectedVersion = 0, owner = "") {
  const supabase = service();
  if (!supabase) {
    writeSession(session);
    return { ok: true as const };
  }
  if (!owner) {
    const { error } = await supabase.from("whatsapp_sessions").upsert({
      phone: session.phone,
      state: session,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("whatsapp_session_save_failed");
    return { ok: true as const };
  }
  const { data, error } = await supabase.rpc("save_whatsapp_session", {
    p_phone: session.phone,
    p_state: session,
    p_version: expectedVersion,
    p_owner: owner,
  });
  if (error) throw new Error("whatsapp_session_save_failed");
  const row = asRecord(data);
  if (row?.ok === true) return { ok: true as const };
  if (row?.error === "conflict") return { ok: false as const, error: "conflict" as const };
  throw new Error("whatsapp_session_save_failed");
}

export async function enqueueWhatsappReplies(inboundId: string, to: string, messages: WaOutbound[]) {
  const supabase = service();
  if (!supabase) {
    await enqueueReplies(inboundId, to, messages);
    return;
  }
  const { error } = await supabase.rpc("enqueue_whatsapp_replies", {
    p_inbound_id: inboundId,
    p_to: to,
    p_messages: messages,
  });
  if (error) throw new Error("whatsapp_reply_enqueue_failed");
}

export async function releaseWhatsappInbox(messageId: string) {
  forgetInbox(messageId);
  const supabase = service();
  if (!supabase) return;
  const { error } = await supabase.rpc("release_whatsapp_inbox", { p_message_id: messageId });
  if (error) throw new Error("whatsapp_inbox_release_failed");
}

export async function notifyWhatsappRateLimit(phone: string) {
  const text = "You're sending messages too quickly. Wait a few minutes, then try again.";
  const supabase = service();
  if (!supabase) {
    if (rateNotices.has(phone)) return;
    rateNotices.add(phone);
    await enqueueNotice({ to: phone, body: text, template: WHATSAPP_TEMPLATES.rateLimit });
    return;
  }
  const { error } = await supabase.rpc("note_whatsapp_rate_limit", { p_phone: phone });
  if (error) throw new Error("whatsapp_rate_limit_failed");
}

/** True when the database, not the in-memory sessions, owns the warning. */
export async function queueRemoteHoldWarnings(now: number): Promise<boolean> {
  const supabase = service();
  if (!supabase) return false;
  const { error } = await supabase.rpc("queue_whatsapp_hold_warnings", { p_now: new Date(now).toISOString() });
  if (error) throw new Error("whatsapp_hold_warning_failed");
  return true;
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

/** Null means "use the local example events". An array is the database catalogue. Outside local preview a missing client or failed lookup returns [] so fixtures never leak. */
export async function loadWhatsappCatalogue(): Promise<CatalogueEvent[] | null> {
  const supabase = service();
  if (!supabase) return isLocalPreview() ? null : [];
  try {
    const { data, error } = await supabase.rpc("whatsapp_catalogue");
    if (error || !Array.isArray(data)) return [];
    return data.flatMap(mapEvent);
  } catch {
    return [];
  }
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

export async function deliverRemoteWhatsappOutbox(
  send: (to: string, body: string, message?: WaOutbound) => Promise<boolean | { ok: boolean; error?: string | null }>,
) {
  const supabase = service();
  if (!supabase) return;
  const owner = crypto.randomUUID();
  const { data, error } = await supabase.rpc("claim_whatsapp_outbox", { p_limit: 20, p_owner: owner });
  if (error) throw new Error("whatsapp_outbox_claim_failed");
  const rows = Array.isArray(data) ? data : [];
  for (const row of rows) {
    const record = asRecord(row);
    const payload = asRecord(record?.payload);
    const id = typeof record?.id === "string" ? record.id : "";
    const to = typeof payload?.to === "string" ? payload.to : "";
    const body = typeof payload?.body === "string" ? payload.body : "";
    const message = asRecord(payload?.message) as WaOutbound | null;
    const template = typeof record?.template_id === "string" && record.template_id
      ? record.template_id
      : typeof message?.template === "string"
        ? message.template
        : "";
    const allowed = new Set<string>(Object.values(WHATSAPP_TEMPLATES));
    let ok = false;
    let error: string | null = null;
    if (id && to && body && allowed.has(template)) {
      try {
        const result = await send(to, body, message ?? undefined);
        if (typeof result === "boolean") {
          ok = result;
        } else {
          ok = result.ok;
          error = result.error ?? null;
        }
      } catch (caught) {
        ok = false;
        const name = caught instanceof Error ? caught.name : "Error";
        error = `send_exception ${name}`.slice(0, 200);
      }
    } else if (id) {
      error = "malformed_payload";
    }
    if (!id) continue;
    const finished = await supabase.rpc("finish_whatsapp_outbox", {
      p_id: id,
      p_ok: ok,
      p_owner: owner,
      p_error: error ?? undefined,
    });
    if (finished.error) throw new Error("whatsapp_outbox_finish_failed");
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
      whatsappCode: typeof row.whatsapp_code === "string" ? row.whatsapp_code : undefined,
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
