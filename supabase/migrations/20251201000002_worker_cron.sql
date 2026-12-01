-- Minute worker (pg_cron + pg_net). Owner enables extensions on staging and sets secrets in Vault.
-- Do not store CRON_SECRET or Worker URL in this repo.

comment on table public.worker_heartbeats is
  'Slice 0 heartbeat rows from POST /api/internal/minute-worker (CRON_SECRET).';

comment on table public.outbox_messages is
  'Lease fields: lease_owner, lease_expires_at, tries, next_try_at — swept by minute worker.';

-- Owner configures on Supabase staging after Worker URL is known:
--   select cron.schedule(
--     'myticket-minute-worker',
--     '* * * * *',
--     $$
--     select net.http_post(
--       url := '<STAGING_WORKER_URL>/api/internal/minute-worker',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
--       ),
--       body := '{}'::jsonb
--     );
--     $$
--   );

create or replace function public.sweep_expired_outbox_leases()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare updated int;
begin
  update public.outbox_messages
  set status = 'pending', lease_owner = null, lease_expires_at = null
  where status = 'leased'
    and lease_expires_at is not null
    and lease_expires_at < now();
  get diagnostics updated = row_count;
  return updated;
end;
$$;

grant execute on function public.sweep_expired_outbox_leases() to service_role;