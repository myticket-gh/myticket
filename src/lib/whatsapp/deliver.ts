import { ConfigMissingError, readWhatsappSender } from "@/lib/env/myticket";

import { graphPayload, type WaOutbound } from "./outbound";
import { markWhatsappOutboxSent, pendingWhatsappOutbox } from "./outbox";
import { deliverRemoteWhatsappOutbox } from "./remote";

type GraphSendResult = { ok: boolean; error: string | null; skipped: boolean };

async function graphSend(to: string, body: string, message?: WaOutbound): Promise<GraphSendResult> {
  const creds = readWhatsappSender();
  if (creds.state === "missing") throw new ConfigMissingError();
  if (creds.state !== "set") return { ok: false, error: null, skipped: true };
  const token = creds.token;
  const phoneId = creds.phoneNumberId;
  const payload = message ? graphPayload(to, message) : { messaging_product: "whatsapp", to: to.replace(/\D/g, ""), type: "text", text: { body } };
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (caught) {
    const name = caught instanceof Error && /^[A-Za-z][A-Za-z0-9_]*$/.test(caught.name) ? caught.name : "Error";
    return { ok: false, error: `graph_fetch ${name}`.slice(0, 200), skipped: false };
  }
  if (response.ok) return { ok: true, error: null, skipped: false };
  let name = "graph_error";
  try {
    const json = (await response.json()) as { error?: { type?: unknown } };
    const type = json.error?.type;
    if (typeof type === "string" && /^[A-Za-z0-9_]+$/.test(type)) name = type;
  } catch {
    name = "graph_error";
  }
  return { ok: false, error: `${response.status} ${name}`.slice(0, 200), skipped: false };
}

/** Sends pending WhatsApp outbox rows. With no token, local rows are marked sent so they do not retry forever. Database rows stay pending until Graph accepts them. */
export async function deliverWhatsappOutbox() {
  for (const item of pendingWhatsappOutbox()) {
    try {
      const result = await graphSend(item.to, item.body, item.message);
      if (result.ok || result.skipped) markWhatsappOutboxSent(item.id);
    } catch (caught) {
      if (caught instanceof ConfigMissingError) throw caught;
      // Leave the row pending so the next minute can retry.
    }
  }
  await deliverRemoteWhatsappOutbox(async (to, body, message) => {
    const result = await graphSend(to, body, message);
    if (result.skipped) return false;
    return result.ok ? true : { ok: false, error: result.error };
  });
}
