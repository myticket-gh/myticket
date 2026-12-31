-- Wave 6E: worker_heartbeats retention + trigger-only SECURITY DEFINER grant hardening.
begin;
select plan(22);

-- prune_worker_heartbeats exists, is SECURITY DEFINER, and pins search_path.
select has_function('public', 'prune_worker_heartbeats', array['integer'], 'prune_worker_heartbeats(integer) exists');
select ok(
  (
    select p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg like 'search_path=%'
      )
    from pg_proc p
    where p.oid = 'public.prune_worker_heartbeats(integer)'::regprocedure
  ),
  'prune_worker_heartbeats is security definer with a fixed search_path'
);
select ok(
  not has_function_privilege('anon', 'public.prune_worker_heartbeats(integer)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.prune_worker_heartbeats(integer)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.prune_worker_heartbeats(integer)', 'EXECUTE'),
  'only service_role can execute prune_worker_heartbeats'
);
select ok(
  not has_function_privilege('anon', 'private.worker_heartbeats_prune_after_insert()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'private.worker_heartbeats_prune_after_insert()', 'EXECUTE'),
  'anon and authenticated cannot execute the heartbeat prune trigger function'
);
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and tablename = 'worker_heartbeats'
      and indexname = 'worker_heartbeats_received_at_idx'
  ),
  'worker_heartbeats has an index on received_at'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.worker_heartbeats'::regclass
      and tgname = 'worker_heartbeats_prune_after_insert'
      and not tgisinternal
  ),
  'worker_heartbeats prunes old rows after each insert statement'
);

-- Retention behaviour.
delete from public.worker_heartbeats;
insert into public.worker_heartbeats (source, received_at)
select 'minute_worker', now() - interval '30 days' from generate_series(1, 12);
insert into public.worker_heartbeats (source, received_at)
select 'minute_worker', now() - interval '3 days' from generate_series(1, 4);

select is(
  (select count(*)::int from public.worker_heartbeats where received_at < now() - interval '7 days'),
  0,
  'inserting a heartbeat removes rows older than 7 days'
);
select is(
  (select count(*)::int from public.worker_heartbeats),
  4,
  'recent heartbeats are kept'
);

insert into public.worker_heartbeats (source, received_at)
values ('minute_worker', now() - interval '3 days');
select is(
  public.prune_worker_heartbeats(1),
  5,
  'prune_worker_heartbeats(1) deletes rows older than 1 day'
);
select is(
  (select count(*)::int from public.worker_heartbeats),
  0,
  'no rows older than 1 day remain after prune_worker_heartbeats(1)'
);

insert into public.worker_heartbeats (source, received_at)
values ('minute_worker', now() - interval '2 hours');
select is(
  public.prune_worker_heartbeats(0),
  0,
  'keep_days below 1 is clamped so recent heartbeats are never wiped'
);
select is(
  public.prune_worker_heartbeats(null),
  0,
  'null keep_days falls back to the 7 day default'
);

-- RLS on worker_heartbeats is unchanged.
set local role authenticated;
select is((select count(*)::int from public.worker_heartbeats), 0, 'authenticated still cannot read worker_heartbeats');
select throws_ok(
  $$ select public.prune_worker_heartbeats(7) $$,
  '42501',
  null,
  'authenticated cannot call prune_worker_heartbeats'
);
reset role;
set local role anon;
select throws_ok(
  $$ select public.prune_worker_heartbeats(7) $$,
  '42501',
  null,
  'anon cannot call prune_worker_heartbeats'
);
reset role;

-- Trigger-only SECURITY DEFINER functions are no longer directly executable.
select ok(
  (
    select bool_and(
      not has_function_privilege('anon', fn::regprocedure, 'EXECUTE')
      and not has_function_privilege('authenticated', fn::regprocedure, 'EXECUTE')
    )
    from unnest(array[
      'private.coupon_uses_match_paid()',
      'private.guard_coupon_on_pay()',
      'private.refuse_closed_sale()',
      'private.guard_ticket_refund_cap()'
    ]) as fn
  ),
  'trigger-only security definer functions are not executable by anon or authenticated'
);
select is(
  (
    select count(*)::int from pg_trigger
    where not tgisinternal
      and tgfoid in (
        'private.coupon_uses_match_paid()'::regprocedure,
        'private.guard_coupon_on_pay()'::regprocedure,
        'private.refuse_closed_sale()'::regprocedure,
        'private.guard_ticket_refund_cap()'::regprocedure
      )
  ),
  5,
  'the hardened functions are still attached to their table triggers'
);

-- The trigger still fires for a writer that no longer holds EXECUTE on it.
grant insert on public.refunds to authenticated;
set local role authenticated;
select throws_ok(
  $$ insert into public.refunds (order_id, amount_pesewas) values (gen_random_uuid(), 1) $$,
  '23514',
  'refund cap exceeded',
  'refund cap trigger still runs for authenticated after EXECUTE was revoked'
);
reset role;

-- Public buyer / token RPCs stay callable by anon.
select ok(
  (
    select bool_and(has_function_privilege('anon', fn::regprocedure, 'EXECUTE'))
    from unnest(array[
      'public.claim_transfer_lookup(text)',
      'public.claim_transfer_start(text)',
      'public.claim_transfer_verify(text,text,text)',
      'public.email_change_undo(text)',
      'public.event_has_date_change(uuid)',
      'public.preview_refund_details(text)',
      'public.public_event(text,text)',
      'public.resolve_share_code(text)',
      'public.submit_refund_details(text,text,text,text)'
    ]) as fn
  ),
  'anon buyers keep execute on the public token and slug RPCs'
);

-- Signed-in buyer, organizer, scanner, account, and admin RPCs stay callable by authenticated.
select ok(
  (
    select bool_and(has_function_privilege('authenticated', fn::regprocedure, 'EXECUTE'))
    from unnest(array[
      'public.buyer_my_tickets()',
      'public.buyer_receipt(text)',
      'public.transfer_ticket(uuid,text)',
      'public.cancel_transfer(uuid)',
      'public.create_organizer(text,text)',
      'public.publish_event(uuid)',
      'public.organiser_save_tier(uuid,uuid,text,integer,integer,timestamptz,timestamptz,boolean,integer)',
      'public.organiser_check_in(uuid,uuid)',
      'public.organiser_guest_list(uuid,text)',
      'public.cancel_event(uuid,text,text)',
      'public.change_event_date(uuid,text,timestamptz,timestamptz)',
      'public.event_sales(uuid)',
      'public.start_pack_payment(uuid,integer,text)',
      'public.account_stepup_start(text)',
      'public.delete_account(text)',
      'public.admin_payout_snapshot()',
      'public.list_failed_refunds()',
      'private.current_profile_id()',
      'private.is_platform_admin()',
      'private.organizer_ids_for_profile()'
    ]) as fn
  ),
  'authenticated buyers, organizers, scanners, and admins keep their RPCs and RLS helpers'
);

-- Worker-only RPCs stay service_role only.
select ok(
  not has_function_privilege('anon', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.sweep_expired_outbox_leases()', 'EXECUTE'),
  'worker-only RPCs remain service_role only'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.worker_heartbeats'::regclass),
  'worker_heartbeats still has row level security enabled'
);

select * from finish();
rollback;
