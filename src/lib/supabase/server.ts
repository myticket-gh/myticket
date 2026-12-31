import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

import type { Database } from "./database.types";

export type { AuthenticatedUserResult } from "./auth-user";
export { getAuthenticatedUser, isRetryableAuthError } from "./auth-user";
export type { SupabaseDbClient, SupabaseRpcName } from "./rpc-dynamic";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

let cachedPublicClient: { key: string; client: SupabaseClient<Database> } | null = null;
let cachedServiceClient: { key: string; client: SupabaseClient<Database> } | null = null;

async function isHttpsServerRequest(): Promise<boolean> {
  try {
    const hdrs = await headers();
    const proto = hdrs.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (proto === "https") return true;
    if (proto === "http") return false;
    const host = (hdrs.get("host") ?? "").toLowerCase();
    return Boolean(host) && !host.startsWith("localhost") && !host.startsWith("127.0.0.1") && !host.startsWith("[::1]");
  } catch {
    return false;
  }
}

export async function hasAuthCookie(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    return cookieStore.getAll().some((cookie) => cookie.name.includes("auth-token"));
  } catch {
    return false;
  }
}

export async function createClient() {
  const cookieStore = await cookies();
  const isHttps = await isHttpsServerRequest();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase public env is not configured.");
  }

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              path: options?.path ?? "/",
              secure: isHttps ? true : options?.secure,
              sameSite: options?.sameSite ?? "lax",
            }),
          );
        } catch {
          /* Server Component — ignore */
        }
      },
    },
  });
}

export function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase public env is not configured.");
  }
  const cacheKey = `${url}::${key}`;
  if (cachedPublicClient && cachedPublicClient.key === cacheKey) {
    return cachedPublicClient.client;
  }
  const client = createSupabaseClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedPublicClient = { key: cacheKey, client };
  return client;
}

export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  const cacheKey = `${url}::${key}`;
  if (cachedServiceClient && cachedServiceClient.key === cacheKey) {
    return cachedServiceClient.client;
  }
  const client = createSupabaseClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedServiceClient = { key: cacheKey, client };
  return client;
}
