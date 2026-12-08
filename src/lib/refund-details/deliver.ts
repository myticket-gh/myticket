import { ConfigMissingError, readWhatsappSender } from "@/lib/env/myticket";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data?: unknown; error?: { message?: string } | null }>;
};

type Claimed = {
  id?: string;
  template_id?: string;
  payload?: { to?: string; subject?: string; text?: string };
};

const BATCH = 5;

/** Off unless the owner sets true or 1. Same shape as isPayoutReleaseEnabled. */
export function isRefundDetailsSendEnabled(): boolean {
  const flag = process.env.REFUND_DETAILS_SEND_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}

function emailReady(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

function whatsappReady(): boolean {
  const read = readWhatsappSender();
  if (read.state === "missing") throw new ConfigMissingError();
  return read.state === "set";
}

function safeName(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(value) || /^[0-9a-f]{32}$/i.test(value)) {
    return fallback;
  }
  return value;
}

function rowsFrom(data: unknown): Claimed[] {
  try {
    const value = typeof data === "string" ? JSON.parse(data) : data;
    return Array.isArray(value) ? (value as Claimed[]) : [];
  } catch {
    return [];
  }
}

async function providerResult(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  fallback: string,
): Promise<{ ok: boolean; error: string | null }> {
  const response = await fetchImpl(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  if (response.ok) return { ok: true, error: null };
  let name = fallback;
  try {
    const json = (await response.json()) as { name?: unknown; error?: { type?: unknown } };
    const candidate = url.includes("graph.facebook.com") ? json.error?.type : json.name;
    name = safeName(candidate, fallback);
  } catch {
    name = fallback;
  }
  return { ok: false, error: `${response.status} ${name}`.slice(0, 200) };
}

async function finish(
  client: RpcClient,
  id: string,
  owner: string,
  result: { ok: boolean; error: string | null },
): Promise<void> {
  const finished = await client.rpc("finish_refund_details_outbox", {
    p_id: id,
    p_ok: result.ok,
    p_owner: owner,
    p_error: result.error,
  });
  if (finished.error) throw new Error("refund_details_finish_failed");
}

async function deliverChannel(
  client: RpcClient,
  channel: "email" | "whatsapp",
  fetchImpl: typeof fetch,
): Promise<void> {
  const owner = crypto.randomUUID();
  const claim = await client.rpc("claim_refund_details_outbox", {
    p_channel: channel,
    p_limit: BATCH,
    p_owner: owner,
  });
  if (claim.error) throw new Error("refund_details_claim_failed");
  for (const row of rowsFrom(claim.data)) {
    const id = typeof row?.id === "string" ? row.id : "";
    const payload = row?.payload;
    const to = typeof payload?.to === "string" ? payload.to.trim() : "";
    const text = typeof payload?.text === "string" ? payload.text : "";
    const subject = typeof payload?.subject === "string" ? payload.subject : "";
    if (!id) continue;
    const usable = channel === "email" ? Boolean(to && subject && text) : Boolean(to && text);
    if (!usable) {
      await finish(client, id, owner, { ok: false, error: "malformed_payload" });
      continue;
    }
    let result: { ok: boolean; error: string | null };
    try {
      if (channel === "email") {
        const key = process.env.RESEND_API_KEY ?? "";
        const from = process.env.RESEND_FROM ?? "";
        result = await providerResult(
          fetchImpl,
          "https://api.resend.com/emails",
          { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          { from, to: [to], subject, text },
          "resend_error",
        );
      } else {
        const sender = readWhatsappSender();
        const token = sender.state === "set" ? sender.token : "";
        const phoneId = sender.state === "set" ? sender.phoneNumberId : "";
        const digits = to.replace(/\D/g, "");
        if (!digits) {
          result = { ok: false, error: "malformed_payload" };
        } else {
          // shortcut: free-form text only reaches a buyer inside Meta's 24-hour window; a utility template waits until the production domain exists (D-62).
          result = await providerResult(
            fetchImpl,
            `https://graph.facebook.com/v21.0/${phoneId}/messages`,
            { authorization: `Bearer ${token}`, "content-type": "application/json" },
            { messaging_product: "whatsapp", to: digits, type: "text", text: { body: text } },
            "graph_error",
          );
        }
      }
    } catch (error) {
      const name = safeName(error instanceof Error ? error.name : "Error", "Error");
      result = { ok: false, error: `send_exception ${name}`.slice(0, 200) };
    }
    await finish(client, id, owner, result);
  }
}

/** Claims and sends refund-details notices. A channel that is off makes no database call. */
export async function deliverRefundDetailsNotices(client: RpcClient, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!isRefundDetailsSendEnabled()) return;
  if (emailReady()) await deliverChannel(client, "email", fetchImpl);
  if (whatsappReady()) await deliverChannel(client, "whatsapp", fetchImpl);
}
