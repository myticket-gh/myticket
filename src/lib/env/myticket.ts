/**
 * RED stub for step 019. Reads the old names on purpose so the new tests fail.
 * The implementation commit replaces this file. Do not ship this stub.
 */

export const MYTICKET_META_APP_ID = "";

export function readPaystackSecret(): { state: "set"; value: string } | { state: "local_stub" } | { state: "missing"; error: "config_missing"; status: 503 } {
  const value = process.env.PAYSTACK_SECRET_KEY || process.env.MYTICKET_PAYSTACK_SECRET_KEY || "";
  return { state: "set", value };
}

export function readWhatsappSender():
  | { state: "set"; token: string; phoneNumberId: string }
  | { state: "local_stub" }
  | { state: "missing"; error: "config_missing"; status: 503 } {
  return {
    state: "set",
    token: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  };
}

export function readPesowasEnv(name: string): number | undefined {
  const legacy = name.startsWith("MYTICKET_") ? name.slice("MYTICKET_".length) : name;
  const raw = (process.env[name] || process.env[legacy] || "").trim();
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function legacyProviderEnvNames(): string[] {
  return [];
}
