/** PostgREST RPC: public SECURITY INVOKER wrapper → private.is_platform_admin */
export async function queryIsPlatformAdminDb(
  rpc: (fn: "is_platform_admin") => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<boolean> {
  const { data, error } = await rpc("is_platform_admin");
  return !error && data === true;
}