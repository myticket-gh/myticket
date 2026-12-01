import { graphPayload, type WaOutbound } from "./outbound";
import { markWhatsappOutboxSent, pendingWhatsappOutbox } from "./outbox";
import { deliverRemoteWhatsappOutbox } from "./remote";

async function graphSend(to: string, body: string, message?: WaOutbound): Promise<"sent" | "skipped" | "failed"> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return "skipped";
  const payload = message ? graphPayload(to, message) : { messaging_product: "whatsapp", to: to.replace(/\D/g, ""), type: "text", text: { body } };
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8_000),
  });
  return response.ok ? "sent" : "failed";
}

/** Sends pending WhatsApp outbox rows. With no token, local rows are marked sent so they do not retry forever. Database rows stay pending until Graph accepts them. */
export async function deliverWhatsappOutbox() {
  for (const item of pendingWhatsappOutbox()) {
    const result = await graphSend(item.to, item.body, item.message);
    if (result === "failed") continue;
    markWhatsappOutboxSent(item.id);
  }
  await deliverRemoteWhatsappOutbox(async (to, body, message) => (await graphSend(to, body, message)) === "sent");
}
