import type { SupabaseClient, User } from "@supabase/supabase-js";

import type { Database } from "./database.types";

export type AuthenticatedUserResult = {
  user: User | null;
  error: unknown;
  transientError: boolean;
};

export function isRetryableAuthError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const rec = error as { name?: unknown; status?: unknown; code?: unknown; message?: unknown };
  const name = typeof rec.name === "string" ? rec.name : "";
  const status = typeof rec.status === "number" ? rec.status : null;
  const message = typeof rec.message === "string" ? rec.message.toLowerCase() : "";
  if (name === "AuthRetryableFetchError" || name === "AbortError") return true;
  if (status === 0 || status === 429 || (status !== null && status >= 500)) return true;
  if (
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("timeout") ||
    message.includes("econnreset") ||
    message.includes("upstream")
  ) {
    return true;
  }
  return false;
}

export async function getAuthenticatedUser(
  supabase: Pick<SupabaseClient<Database>, "auth">,
  options?: { retryDelayMs?: number },
): Promise<AuthenticatedUserResult> {
  const delayMs = options?.retryDelayMs ?? 150;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (data.user && !error) {
        return { user: data.user, error: null, transientError: false };
      }
      if (!isRetryableAuthError(error)) {
        return { user: null, error: error ?? null, transientError: false };
      }
      if (attempt === 0 && delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else if (attempt === 1) {
        return { user: null, error, transientError: true };
      }
    } catch (error) {
      if (!isRetryableAuthError(error)) {
        return { user: null, error, transientError: false };
      }
      if (attempt === 0 && delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else if (attempt === 1) {
        return { user: null, error, transientError: true };
      }
    }
  }
  return { user: null, error: null, transientError: true };
}
