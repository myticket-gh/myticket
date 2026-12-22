import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";

export type SupabaseDbClient = SupabaseClient<Database>;
export type SupabaseRpcName = keyof Database["public"]["Functions"];

/** Call a Postgres RPC when the function name is only known at runtime. */
export function rpcDynamic(
  client: SupabaseDbClient,
  fn: string,
  args?: Record<string, unknown>,
) {
  return client.rpc(fn as SupabaseRpcName, (args ?? {}) as never);
}