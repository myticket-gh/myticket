import { appEnvironment } from "@/lib/runtime-env";

/**
 * Server-only. This is the only module that reads Paystack or WhatsApp env.
 * My Ticket's Meta app. The webhook body does not include this id, so it is not checked at runtime.
 */
export const MYTICKET_META_APP_ID = "2324112311765572";

const LEGACY_PREFIXES = ["PAYSTACK_", "WHATSAPP_", "META_"] as const;

export class ConfigMissingError extends Error {
  readonly status = 503;
  readonly error = "config_missing" as const;

  constructor() {
    super("config_missing");
    this.name = "ConfigMissingError";
  }
}

export function isConfigMissing(error: unknown): error is ConfigMissingError {
  return error instanceof ConfigMissingError;
}

export type SecretRead =
  | { state: "set"; value: string }
  | { state: "local_stub" }
  | { state: "missing"; error: "config_missing"; status: 503 };

export type WhatsappSenderRead =
  | { state: "set"; token: string; phoneNumberId: string }
  | { state: "local_stub" }
  | { state: "missing"; error: "config_missing"; status: 503 };

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function outsideLocal(): boolean {
  return appEnvironment() !== "local";
}

/** Old Paystack, WhatsApp, and Meta names that are set. Outside local, each name is logged. Values are never logged. */
export function legacyProviderEnvNames(): string[] {
  const names: string[] = [];
  for (const name of Object.keys(process.env)) {
    if (name.startsWith("MYTICKET_")) continue;
    if (!LEGACY_PREFIXES.some((prefix) => name.startsWith(prefix))) continue;
    const value = process.env[name];
    if (typeof value !== "string" || value.trim().length === 0) continue;
    names.push(name);
  }
  names.sort();
  if (outsideLocal()) {
    for (const name of names) {
      console.warn("Ignoring legacy env name " + name);
    }
  }
  return names;
}

function unset(required: boolean): SecretRead {
  if (!required || !outsideLocal()) return { state: "local_stub" };
  return { state: "missing", error: "config_missing", status: 503 };
}

export function readPaystackSecret(): SecretRead {
  legacyProviderEnvNames();
  const value = nonEmpty(process.env.MYTICKET_PAYSTACK_SECRET_KEY);
  if (value) return { state: "set", value };
  return unset(true);
}

/** Set secret, null on the local stub, or a config error outside local. */
export function requirePaystackSecret(): string | null {
  const read = readPaystackSecret();
  switch (read.state) {
    case "set":
      return read.value;
    case "local_stub":
      return null;
    case "missing":
      throw new ConfigMissingError();
    default: {
      const neverRead: never = read;
      return neverRead;
    }
  }
}

export function paystackSecretValue(): string | undefined {
  const read = readPaystackSecret();
  return read.state === "set" ? read.value : undefined;
}

export function readWhatsappSender(): WhatsappSenderRead {
  legacyProviderEnvNames();
  const token = nonEmpty(process.env.MYTICKET_WHATSAPP_ACCESS_TOKEN);
  const phoneNumberId = nonEmpty(process.env.MYTICKET_WHATSAPP_PHONE_NUMBER_ID);
  if (token && phoneNumberId) return { state: "set", token, phoneNumberId };
  if (!outsideLocal()) return { state: "local_stub" };
  return { state: "missing", error: "config_missing", status: 503 };
}

export function readWhatsappVerifyToken(): SecretRead {
  return readRequiredWhatsapp("MYTICKET_WHATSAPP_VERIFY_TOKEN");
}

export function readWhatsappAppSecret(): SecretRead {
  return readRequiredWhatsapp("MYTICKET_WHATSAPP_APP_SECRET");
}

function readRequiredWhatsapp(name: "MYTICKET_WHATSAPP_VERIFY_TOKEN" | "MYTICKET_WHATSAPP_APP_SECRET"): SecretRead {
  legacyProviderEnvNames();
  const value = nonEmpty(process.env[name]);
  if (value) return { state: "set", value };
  return unset(true);
}

export function readWhatsappAllowlist(): string {
  legacyProviderEnvNames();
  return nonEmpty(process.env.MYTICKET_WHATSAPP_TEST_ALLOWLIST) ?? "";
}

export function readWhatsappAcceptAllSenders(): boolean {
  legacyProviderEnvNames();
  return process.env.MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS === "true";
}

export function readWhatsappDisplayNumber(): string {
  legacyProviderEnvNames();
  return nonEmpty(process.env.MYTICKET_WHATSAPP_DISPLAY_NUMBER) ?? "";
}

export function readWhatsappChargeEmail(): string {
  legacyProviderEnvNames();
  return nonEmpty(process.env.MYTICKET_WHATSAPP_CHARGE_EMAIL) ?? "";
}

/** Pesewas override. Only MYTICKET_PAYSTACK_TRANSFER_* names are read. An old name returns undefined. */
export function readPesowasEnv(name: string): number | undefined {
  legacyProviderEnvNames();
  if (!name.startsWith("MYTICKET_PAYSTACK_TRANSFER_")) return undefined;
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}
