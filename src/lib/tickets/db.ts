import { rpcDynamic } from "@/lib/supabase/rpc-dynamic";
import { createServiceClient } from "@/lib/supabase/server";

export async function ticketRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const supabase = createServiceClient();
  if (!supabase) throw new Error("ticket_db_unconfigured");
  const { data, error } = await rpcDynamic(supabase, name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
