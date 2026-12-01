export function parseAdminAllowlistEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export type AdminAccessInput = {
  userEmail: string | null | undefined;
  allowlistEmails: string[];
  isPlatformAdminDb: boolean;
};

/**
 * Fail closed: without a DB platform-admin row, an empty env allowlist denies everyone.
 * With env entries, the signed-in user's email must match, unless they are a DB platform admin.
 */
export function canAccessAdmin(input: AdminAccessInput): boolean {
  const email = input.userEmail?.trim().toLowerCase();
  if (!email) return false;
  if (input.isPlatformAdminDb) return true;
  if (input.allowlistEmails.length === 0) return false;
  return input.allowlistEmails.includes(email);
}