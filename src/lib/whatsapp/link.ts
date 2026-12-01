/** Public placeholder until the owner sets WHATSAPP_DISPLAY_NUMBER (D-79). Not a secret. */
export const WHATSAPP_PLACEHOLDER_NUMBER = "233300000000";

export function whatsappDisplayNumber(): string {
  const raw = (process.env.WHATSAPP_DISPLAY_NUMBER || WHATSAPP_PLACEHOLDER_NUMBER).replace(/\D/g, "");
  return raw || WHATSAPP_PLACEHOLDER_NUMBER;
}

/** Deep link from the event page. The prefilled text is the slug, never the title. */
export function whatsappEventLink(slug: string): string {
  const safe = slug.trim();
  return `https://wa.me/${whatsappDisplayNumber()}?text=${encodeURIComponent(safe)}`;
}
