import { appEnvironment } from "@/lib/runtime-env";

/**
 * Empty allowlist is closed outside local dev.
 * WHATSAPP_ACCEPT_ALL_SENDERS=true is the only production switch that accepts every sender.
 */
export function whatsappSenderAllowed(phone: string): boolean {
  const list = (process.env.WHATSAPP_TEST_ALLOWLIST ?? "")
    .split(",")
    .map((item) => item.replace(/\D/g, ""))
    .filter(Boolean);
  const digits = phone.replace(/\D/g, "");
  if (list.length > 0) return list.includes(digits);
  if (process.env.WHATSAPP_ACCEPT_ALL_SENDERS === "true") return true;
  return appEnvironment() === "local";
}

/**
 * The word PAID is a local/test stand-in only.
 * A missing Paystack secret is not enough, and staging/production never accept it.
 */
export function paidWordAllowed(): boolean {
  if (process.env.PAYSTACK_SECRET_KEY) return false;
  const named = process.env.APP_ENV || process.env.ENVIRONMENT || "";
  if (named === "production" || named === "staging") return false;
  if (named === "local") return true;
  return process.env.NODE_ENV === "test";
}
