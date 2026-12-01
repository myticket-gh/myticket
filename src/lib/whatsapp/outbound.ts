export type WaButton = { id: string; title: string };
export type WaListRow = { id: string; title: string; description?: string };

/** One outbound WhatsApp message. A link button is its own message (D-79). */
export type WaOutbound = {
  text: string;
  template: string;
  buttons?: WaButton[];
  list?: { button: string; rows: WaListRow[] };
  cta?: { displayText: string; url: string };
  imageUrl?: string;
};

export function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : clean.slice(0, max);
}

/** Cloud API body. Reply buttons, lists, and the URL button stay within Meta's limits. */
export function graphPayload(to: string, message: WaOutbound): Record<string, unknown> {
  const recipient = to.replace(/\D/g, "");
  const base = { messaging_product: "whatsapp", to: recipient };
  if (message.imageUrl?.startsWith("https://")) {
    return { ...base, type: "image", image: { link: message.imageUrl, caption: message.text } };
  }
  if (message.cta?.url.startsWith("https://")) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "cta_url",
        body: { text: message.text },
        action: {
          name: "cta_url",
          parameters: { display_text: clip(message.cta.displayText, 20), url: message.cta.url },
        },
      },
    };
  }
  if (message.buttons && message.buttons.length > 0) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: message.text },
        action: {
          buttons: message.buttons.slice(0, 3).map((button) => ({
            type: "reply",
            reply: { id: button.id.slice(0, 256), title: clip(button.title, 20) },
          })),
        },
      },
    };
  }
  if (message.list && message.list.rows.length > 0) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: message.text },
        action: {
          button: clip(message.list.button, 20),
          sections: [
            {
              title: "Choose",
              rows: message.list.rows.slice(0, 10).map((row) => ({
                id: row.id.slice(0, 200),
                title: clip(row.title, 24),
                ...(row.description ? { description: clip(row.description, 72) } : {}),
              })),
            },
          ],
        },
      },
    };
  }
  return { ...base, type: "text", text: { body: message.text } };
}
