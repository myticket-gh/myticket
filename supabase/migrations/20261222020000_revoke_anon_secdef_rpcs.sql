-- Revoke anonymous EXECUTE on privileged public SECURITY DEFINER RPCs.
-- Buyer flows that genuinely need anon stay granted: public event pages,
-- share codes, claim-transfer lookup/start/verify, refund-details token
-- links, and email-change undo links.

revoke all on function public.cancel_event(uuid) from public, anon;
grant execute on function public.cancel_event(uuid) to authenticated, service_role;

revoke all on function public.change_event_date(uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.change_event_date(uuid, text, timestamptz, timestamptz) to authenticated, service_role;

revoke all on function public.request_date_change_code(uuid) from public, anon;
grant execute on function public.request_date_change_code(uuid) to authenticated, service_role;

revoke all on function public.close_expired_date_change_windows() from public, anon, authenticated;
grant execute on function public.close_expired_date_change_windows() to service_role;

revoke all on function public.ticket_refund_state(text) from public, anon;
grant execute on function public.ticket_refund_state(text) to authenticated, service_role;

-- Reveal overload is for the service-role test-code path. Signed-in claim
-- tests still call it as authenticated; anon buyers use the one-arg start.
revoke all on function public.claim_transfer_start(text, boolean) from public, anon;
grant execute on function public.claim_transfer_start(text, boolean) to authenticated, service_role;
