/** PostgREST RPC: public SECURITY INVOKER wrapper → private.sweep_expired_outbox_leases (service_role only). */
export async function sweepExpiredOutboxLeases(
  rpc: (fn: "sweep_expired_outbox_leases") => PromiseLike<{ error: unknown }>,
): Promise<void> {
  const { error } = await rpc("sweep_expired_outbox_leases");
  if (error) {
    throw error;
  }
}