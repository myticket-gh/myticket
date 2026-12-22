/**
 * Strip ambient provider secrets so unit tests match CI regardless of shell env.
 * Vitest loads this via setupFiles before any test file runs.
 */

const KEEP_EXACT = new Set([
  "PATH",
  "HOME",
  "USER",
  "CI",
  "DATABASE_URL",
  "NODE_ENV",
  "TZ",
  "LANG",
  "LC_ALL",
  "TMPDIR",
  "TEMP",
  "TMP",
]);

const STRIP_PREFIXES = [
  "GOOGLE_WALLET_",
  "TURNSTILE_",
  "NEXT_PUBLIC_TURNSTILE_",
  "MYTICKET_",
  "PAYSTACK_",
  "NEXT_PUBLIC_PAYSTACK_",
  "CLOUDFLARE_",
  "CF_ACCESS_",
  "MYTICKET_WHATSAPP_",
  "WHATSAPP_",
  "META_",
];

const STRIP_EXACT = new Set([
  "SUPABASE_SERVICE_ROLE_KEY",
  "CRON_SECRET",
  "RESEND_API_KEY",
  "TICKET_KEY_ENCRYPTION_KEYS",
  "TICKET_KEY_ENCRYPTION_KID",
  "TICKET_SIGNING_PRIVATE_KEY",
]);

function shouldStrip(key: string): boolean {
  if (KEEP_EXACT.has(key)) return false;
  if (key.startsWith("VITEST")) return false;
  if (key.startsWith("npm_")) return false;
  if (STRIP_EXACT.has(key)) return true;
  return STRIP_PREFIXES.some((prefix) => key.startsWith(prefix));
}

for (const key of Object.keys(process.env)) {
  if (shouldStrip(key)) {
    delete process.env[key];
  }
}