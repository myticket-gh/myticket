export type WaMessage = { id: string; from: string; text: string };

type Unknown = Record<string, unknown>;

function object(value: unknown): Unknown | null {
  return value && typeof value === "object" ? (value as Unknown) : null;
}

/** Pulls text, button replies, and list replies out of a Cloud API body. */
export function readWhatsappMessages(payload: unknown): WaMessage[] {
  const root = object(payload);
  const entries = Array.isArray(root?.entry) ? root.entry : [];
  const messages: WaMessage[] = [];
  for (const entry of entries) {
    const changes = Array.isArray(object(entry)?.changes) ? (object(entry)?.changes as unknown[]) : [];
    for (const change of changes) {
      const value = object(object(change)?.value ?? null);
      const rows = Array.isArray(value?.messages) ? value.messages : [];
      for (const row of rows) {
        const message = object(row);
        if (!message) continue;
        const id = typeof message.id === "string" ? message.id : "";
        const from = typeof message.from === "string" ? message.from : "";
        if (!id || !from) continue;
        const text = messageText(message);
        if (text) messages.push({ id, from, text });
      }
    }
  }
  return messages;
}

function messageText(message: Unknown): string {
  if (message.type === "text") {
    const text = object(message.text);
    return typeof text?.body === "string" ? text.body : "";
  }
  if (message.type === "interactive") {
    const interactive = object(message.interactive);
    const button = object(interactive?.button_reply);
    const list = object(interactive?.list_reply);
    const id = typeof button?.id === "string" ? button.id : typeof list?.id === "string" ? list.id : "";
    return id;
  }
  return "";
}
