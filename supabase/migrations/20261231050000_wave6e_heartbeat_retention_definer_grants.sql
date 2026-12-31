-- Wave 6E: bound worker_heartbeats growth and lock down trigger-only SECURITY DEFINER functions.
-- Additive only: no tables, columns, or RPC signatures are dropped or changed.

-- 1. worker_heartbeats retention -------------------------------------------------
-- The minute worker inserts one row per minute (~1,440/day) and nothing deleted
-- old rows (48k+ rows on staging). Keep the newest 7 days.

create index if not exists worker_heartbeats_received_at_idx
  on public.worker_heartbeats (received_at);

create or replace function public.prune_worker_heartbeats(keep_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keep integer;
  v_deleted integer;
begin
  -- Never allow a caller to wipe recent heartbeats: keep at least 1 day.
  v_keep := greatest(coalesce(keep_days, 7), 1);
  delete from public.worker_heartbeats
  where received_at < pg_catalog.now() - pg_catalog.make_interval(days => v_keep);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.prune_worker_heartbeats(integer) from public, anon, authenticated;
grant execute on function public.prune_worker_heartbeats(integer) to service_role;

-- Piggyback retention on the heartbeat insert itself (statement-level, so one
-- prune per insert statement). Runs as the definer, so it works for the
-- service-role insert from POST /api/internal/minute-worker without app changes.
create or replace function private.worker_heartbeats_prune_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.prune_worker_heartbeats(7);
  return null;
end;
$$;

revoke all on function private.worker_heartbeats_prune_after_insert() from public, anon, authenticated;

drop trigger if exists worker_heartbeats_prune_after_insert on public.worker_heartbeats;
create trigger worker_heartbeats_prune_after_insert
  after insert on public.worker_heartbeats
  for each statement
  execute function private.worker_heartbeats_prune_after_insert();

-- One-off cleanup of the existing backlog.
select public.prune_worker_heartbeats(7);

-- Hourly safety net when pg_cron is available (no-op if it is not).
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and to_regclass('cron.job') is not null then
    if not exists (select 1 from cron.job where jobname = 'myticket-prune-worker-heartbeats') then
      perform cron.schedule(
        'myticket-prune-worker-heartbeats',
        '17 * * * *',
        'select public.prune_worker_heartbeats(7)'
      );
    end if;
  end if;
exception when others then
  raise notice 'worker_heartbeats cron schedule skipped: %', sqlerrm;
end;
$cron$;

-- 2. SECURITY DEFINER grant hardening ------------------------------------------
-- These SECURITY DEFINER functions are trigger-only (they return trigger and are
-- attached to table triggers). They were still executable by anon/authenticated
-- through the default PUBLIC grant. Trigger firing does not check the writing
-- role's EXECUTE privilege, so revoking direct EXECUTE changes no table write.
-- authenticated has USAGE on schema private, so it could call them directly.

revoke all on function private.coupon_uses_match_paid() from public, anon, authenticated;
revoke all on function private.guard_coupon_on_pay() from public, anon, authenticated;
revoke all on function private.refuse_closed_sale() from public, anon, authenticated;
revoke all on function private.guard_ticket_refund_cap() from public, anon, authenticated;
