import { markWhatsappOutboxSent, pendingWhatsappOutbox } from "./outbox";
import { deliverRemoteWhatsappOutbox } from "./remote";

async function graphSend(to: string, body: string): Promise<"sent" | "skipped" | "failed"> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return "skipped";
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/\D/g, ""),
      type: "text",
      text: { body },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  return response.ok ? "sent" : "failed";
}

/** Sends pending WhatsApp outbox rows. With no token, local rows are marked sent so they do not retry forever. Database rows stay pending until Graph accepts them. */
export async function deliverWhatsappOutbox() {
  for (const item of pendingWhatsappOutbox()) {
    const result = await graphSend(item.to, item.body);
    if (result === "failed") continue;
    markWhatsappOutboxSent(item.id);
  }
  await deliverRemoteWhatsappOutbox(async (to, body) => (await graphSend(to, body)) === "sent");
}
