begin;
select plan(36);

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select ok(
  not has_function_privilege('anon', 'private.is_platform_admin()', 'EXECUTE'),
  'anon cannot execute private.is_platform_admin'
);
select ok(
  not has_function_privilege('anon', 'private.current_profile_id()', 'EXECUTE'),
  'anon cannot execute private.current_profile_id'
);
select ok(
  not has_function_privilege('anon', 'private.organizer_ids_for_profile()', 'EXECUTE'),
  'anon cannot execute private.organizer_ids_for_profile'
);
select ok(
  not has_function_privilege('anon', 'private.audit_log_insert_svc(uuid,text,text,text,jsonb)', 'EXECUTE'),
  'anon cannot execute private.audit_log_insert_svc'
);
select ok(
  not has_function_privilege('authenticated', 'private.audit_log_insert_svc(uuid,text,text,text,jsonb)', 'EXECUTE'),
  'authenticated cannot execute private.audit_log_insert_svc'
);

select ok(
  to_regprocedure('public.is_platform_admin()') is not null,
  'public is_platform_admin invoker wrapper exists for PostgREST'
);
select ok(
  to_regprocedure('public.sweep_expired_outbox_leases()') is not null,
  'public sweep_expired_outbox_leases invoker wrapper exists'
);
select ok(
  not has_function_privilege('anon', 'public.is_platform_admin()', 'EXECUTE'),
  'anon cannot execute public is_platform_admin wrapper'
);
select ok(
  not has_function_privilege('anon', 'public.sweep_expired_outbox_leases()', 'EXECUTE'),
  'anon cannot execute public sweep wrapper'
);
select ok(
  not has_function_privilege('authenticated', 'public.sweep_expired_outbox_leases()', 'EXECUTE'),
  'authenticated cannot execute public sweep wrapper'
);
select ok(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_platform_admin'
    limit 1
  ),
  'public is_platform_admin is not SECURITY DEFINER'
);

select ok(
  has_function_privilege('authenticated', 'private.current_profile_id()', 'EXECUTE'),
  'authenticated can execute private.current_profile_id for RLS'
);

select ok(
  has_function_privilege('authenticated', 'public.is_platform_admin()', 'EXECUTE'),
  'authenticated can execute public is_platform_admin wrapper'
);

select ok(
  (
    select bool_and(not has_function_privilege('anon', fn::regprocedure, 'EXECUTE'))
    from unnest(array[
      'public.payout_release_gate()',
      'public.set_payout_release_enabled(boolean,text)',
      'public.set_global_payout_pause(boolean,text)',
      'public.freeze_payouts(uuid,uuid,text)',
      'public.unfreeze_payouts(uuid,uuid,text)',
      'public.admin_payout_snapshot()',
      'public.note_manual_payout_release(text)',
      'private.owner_payout_actor()'
    ]) as fn
  ),
  'anon cannot execute payout control functions'
);

select ok(
  not has_function_privilege('authenticated', 'public.payout_release_gate()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'private.owner_payout_actor()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.set_payout_release_enabled(boolean,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.set_global_payout_pause(boolean,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.freeze_payouts(uuid,uuid,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.unfreeze_payouts(uuid,uuid,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.admin_payout_snapshot()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.note_manual_payout_release(text)', 'EXECUTE'),
  'authenticated can execute only the owner payout controls'
);

select ok(
  has_function_privilege('service_role', 'public.payout_release_gate()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.set_payout_release_enabled(boolean,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.set_global_payout_pause(boolean,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.freeze_payouts(uuid,uuid,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.unfreeze_payouts(uuid,uuid,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.admin_payout_snapshot()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.note_manual_payout_release(text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'private.owner_payout_actor()', 'EXECUTE'),
  'service_role can read the payout gate and cannot freeze or pause'
);

select ok(
  (
    select count(*) = 8 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in (
      'payout_release_gate', 'set_payout_release_enabled', 'set_global_payout_pause',
      'freeze_payouts', 'unfreeze_payouts', 'admin_payout_snapshot', 'note_manual_payout_release'
    ))
    or (n.nspname = 'private' and p.proname = 'owner_payout_actor')
  ),
  'payout control functions are security definer with an empty search_path'
);

select ok(
  not has_function_privilege('anon', 'public.claim_transfer_chunk(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_transfer_chunk(text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_transfer_chunk(text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.claim_scheduled_transfers()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_scheduled_transfers()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_scheduled_transfers()', 'EXECUTE')
  and (
    select count(*) = 2 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('claim_transfer_chunk', 'claim_scheduled_transfers')
  ),
  'claim functions stay service_role only and security definer'
);

select ok(
  not has_function_privilege('anon', 'public.decide_transfer_approval(text,int,text,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.decide_transfer_approval(text,int,text,uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.decide_transfer_approval(text,int,text,uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.apply_transfer_result(text,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.apply_transfer_result(text,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.apply_transfer_result(text,text)', 'EXECUTE')
  and (
    select count(*) = 2 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('decide_transfer_approval', 'apply_transfer_result')
  ),
  'approval and transfer result stay service_role only and security definer'
);

select ok(
  not has_function_privilege('anon', 'public.admin_queue_refund_details_link(uuid,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.admin_queue_refund_details_link(uuid,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.admin_queue_refund_details_link(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.admin_refund_attention()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.admin_refund_attention()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.admin_refund_attention()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.admin_decide_refund_details(uuid,text,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.admin_decide_refund_details(uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.admin_decide_refund_details(uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.admin_paystack_balance_view()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.admin_paystack_balance_view()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.admin_paystack_balance_view()', 'EXECUTE')
  and (
    select count(*) = 4 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'admin_queue_refund_details_link',
        'admin_refund_attention',
        'admin_decide_refund_details',
        'admin_paystack_balance_view'
      )
  ),
  'refund-details and balance owner functions are authenticated only and security definer'
);

select ok(
  has_function_privilege('anon', 'public.preview_refund_details(text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.preview_refund_details(text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.preview_refund_details(text)', 'EXECUTE')
  and has_function_privilege('anon', 'public.submit_refund_details(text,text,text,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.submit_refund_details(text,text,text,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.submit_refund_details(text,text,text,text)', 'EXECUTE')
  and (
    select count(*) = 2 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('preview_refund_details', 'submit_refund_details')
  ),
  'buyer refund-details functions are anon and authenticated and security definer'
);

select ok(
  not has_function_privilege('anon', 'public.claim_daily_paystack_balance()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_daily_paystack_balance()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_daily_paystack_balance()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.finish_daily_paystack_balance(boolean,int,text,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.finish_daily_paystack_balance(boolean,int,text,uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.finish_daily_paystack_balance(boolean,int,text,uuid)', 'EXECUTE')
  and (
    select count(*) = 2 and bool_and(
      p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('claim_daily_paystack_balance', 'finish_daily_paystack_balance')
  ),
  'daily balance claim stays service_role only and security definer'
);

select ok(
  (
    select count(*) = 4
      and bool_and(c.relrowsecurity)
      and bool_and(not has_table_privilege('anon', c.oid, 'SELECT'))
      and bool_and(not has_table_privilege('authenticated', c.oid, 'SELECT'))
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in (
        'refund_detail_links',
        'refund_detail_submissions',
        'paystack_balance_claims',
        'paystack_balance_checks'
      )
  ),
  'refund detail and balance tables enable rls and grant no select to anon or authenticated'
);

select ok(
  not has_function_privilege('anon', 'private.claim_email_outbox(int,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'private.claim_email_outbox(int,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'private.claim_email_outbox(int,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.claim_email_outbox(int,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_email_outbox(int,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_email_outbox(int,text)', 'EXECUTE')
  and (
    select bool_and(
      not p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'claim_email_outbox'
  ),
  'email outbox claim stays a service_role invoker and does not widen grants'
);

select ok(
  case
    when to_regprocedure('private.claim_refund_details_outbox(text,int,text)') is null then false
    when to_regprocedure('public.claim_refund_details_outbox(text,int,text)') is null then false
    when to_regprocedure('private.finish_refund_details_outbox(uuid,boolean,text,text)') is null then false
    when to_regprocedure('public.finish_refund_details_outbox(uuid,boolean,text,text)') is null then false
    else (
      not has_function_privilege('anon', 'private.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'private.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and has_function_privilege('service_role', 'private.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and has_function_privilege('service_role', 'public.claim_refund_details_outbox(text,int,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'private.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'private.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and has_function_privilege('service_role', 'private.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and has_function_privilege('service_role', 'public.finish_refund_details_outbox(uuid,boolean,text,text)', 'EXECUTE')
      and (
        select count(*) = 4
          and bool_and(
            case
              when n.nspname = 'private' and p.proname = 'claim_refund_details_outbox' then p.prosecdef
              else not p.prosecdef
            end
          )
          and bool_and(
            exists (
              select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
              where cfg in ('search_path=', 'search_path=""')
            )
          )
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (
          ('private', 'claim_refund_details_outbox'),
          ('public', 'claim_refund_details_outbox'),
          ('private', 'finish_refund_details_outbox'),
          ('public', 'finish_refund_details_outbox')
        )
      )
    )
  end,
  'refund details outbox claim and finish are service_role only with an empty search_path'
);

select ok(
  not has_function_privilege('anon', 'private.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE'),
  'anon cannot execute private.queue_limit_auto_daily_summary'
);
select ok(
  not has_function_privilege('authenticated', 'private.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE'),
  'authenticated cannot execute private.queue_limit_auto_daily_summary'
);

select ok(
  case
    when to_regprocedure('private.auto_approve_limit_requests(int)') is null then false
    when to_regprocedure('public.auto_approve_limit_requests(int)') is null then false
    when to_regprocedure('private.queue_limit_auto_daily_summary(timestamptz)') is null then false
    when to_regprocedure('public.queue_limit_auto_daily_summary(timestamptz)') is null then false
    when to_regprocedure('public.set_limit_auto_approve_enabled(boolean,text)') is null then false
    when to_regprocedure('public.limit_auto_rule_view()') is null then false
    when to_regprocedure('private.limit_auto_data_reasons(uuid,uuid,int)') is null then false
    else (
      not has_function_privilege('anon', 'public.auto_approve_limit_requests(int)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.auto_approve_limit_requests(int)', 'EXECUTE')
      and has_function_privilege('service_role', 'public.auto_approve_limit_requests(int)', 'EXECUTE')
      and not has_function_privilege('anon', 'private.auto_approve_limit_requests(int)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'private.auto_approve_limit_requests(int)', 'EXECUTE')
      and has_function_privilege('service_role', 'private.auto_approve_limit_requests(int)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE')
      and has_function_privilege('service_role', 'public.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE')
      and has_function_privilege('service_role', 'private.queue_limit_auto_daily_summary(timestamptz)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.set_limit_auto_approve_enabled(boolean,text)', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.set_limit_auto_approve_enabled(boolean,text)', 'EXECUTE')
      and not has_function_privilege('service_role', 'public.set_limit_auto_approve_enabled(boolean,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.limit_auto_rule_view()', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.limit_auto_rule_view()', 'EXECUTE')
      and not has_function_privilege('service_role', 'public.limit_auto_rule_view()', 'EXECUTE')
      and not has_function_privilege('service_role', 'private.limit_auto_data_reasons(uuid,uuid,int)', 'EXECUTE')
      and (
        select count(*) = 7
          and bool_and(
            case
              when n.nspname = 'private' and p.proname = 'auto_approve_limit_requests' then p.prosecdef
              when n.nspname = 'private' and p.proname = 'queue_limit_auto_daily_summary' then p.prosecdef
              when n.nspname = 'private' and p.proname = 'limit_auto_data_reasons' then p.prosecdef
              when n.nspname = 'public' and p.proname = 'set_limit_auto_approve_enabled' then p.prosecdef
              when n.nspname = 'public' and p.proname = 'limit_auto_rule_view' then p.prosecdef
              else not p.prosecdef
            end
          )
          and bool_and(
            exists (
              select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
              where cfg in ('search_path=', 'search_path=""')
            )
          )
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (
          ('private', 'auto_approve_limit_requests'),
          ('public', 'auto_approve_limit_requests'),
          ('private', 'queue_limit_auto_daily_summary'),
          ('public', 'queue_limit_auto_daily_summary'),
          ('public', 'set_limit_auto_approve_enabled'),
          ('public', 'limit_auto_rule_view'),
          ('private', 'limit_auto_data_reasons')
        )
      )
    )
  end,
  '016b limit auto functions keep an empty search_path and the intended grants'
);

select ok(
  to_regprocedure('public.submit_event_report(uuid,text,text,text)') is not null
    and to_regprocedure('public.list_event_reports()') is not null
    and to_regprocedure('public.resolve_event_report(uuid,text,text)') is not null
    and to_regprocedure('public.set_sales_hold(uuid,uuid,text)') is not null
    and to_regprocedure('public.lift_sales_hold(uuid,uuid,text)') is not null
    and to_regprocedure('private.sales_held(uuid,uuid)') is not null
    and not has_function_privilege('anon', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.list_event_reports()', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.list_event_reports()', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.list_event_reports()', 'EXECUTE')
    and not has_function_privilege('anon', 'public.resolve_event_report(uuid,text,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.resolve_event_report(uuid,text,text)', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.resolve_event_report(uuid,text,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.set_sales_hold(uuid,uuid,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.set_sales_hold(uuid,uuid,text)', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.set_sales_hold(uuid,uuid,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.lift_sales_hold(uuid,uuid,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.lift_sales_hold(uuid,uuid,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'private.sales_held(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.sales_held(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.sales_held(uuid,uuid)', 'EXECUTE')
    and (
      select count(*) = 6
        and bool_and(p.prosecdef)
        and bool_and(
          exists (
            select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
            where cfg in ('search_path=', 'search_path=""')
          )
        )
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where (n.nspname, p.proname) in (
        ('public', 'submit_event_report'),
        ('public', 'list_event_reports'),
        ('public', 'resolve_event_report'),
        ('public', 'set_sales_hold'),
        ('public', 'lift_sales_hold'),
        ('private', 'sales_held')
      )
    ),
  '017 report and sales-hold functions keep an empty search_path and the intended grants'
);

select ok(
  to_regprocedure('public.record_organizer_name_check(uuid,boolean,text)') is not null
    and to_regprocedure('private.pause_event_payout_for_daily_reports(uuid,uuid)') is not null
    and not has_function_privilege('anon', 'public.record_organizer_name_check(uuid,boolean,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.record_organizer_name_check(uuid,boolean,text)', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.record_organizer_name_check(uuid,boolean,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'private.pause_event_payout_for_daily_reports(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.pause_event_payout_for_daily_reports(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.pause_event_payout_for_daily_reports(uuid,uuid)', 'EXECUTE')
    and (
      select count(*) = 2
        and bool_and(p.prosecdef)
        and bool_and(
          exists (
            select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
            where cfg in ('search_path=', 'search_path=""')
          )
        )
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where (n.nspname, p.proname) in (
        ('public', 'record_organizer_name_check'),
        ('private', 'pause_event_payout_for_daily_reports')
      )
    ),
  '018 pause and name-check functions keep an empty search_path and the intended grants'
);

select ok(
  has_function_privilege('authenticated', 'public.admin_payout_snapshot()', 'EXECUTE')
    and not has_function_privilege('anon', 'public.admin_payout_snapshot()', 'EXECUTE'),
  '018 authenticated can execute admin_payout_snapshot and anon cannot'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select ok(
  (select count(*)::int from public.events where organizer_id = '44444444-4444-4444-4444-444444444444') >= 1,
  'RLS still allows organiser A to read own events'
);

select is(
  (select count(*)::int from public.events where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'RLS still blocks organiser A from organiser B events'
);

select ok(
  not has_function_privilege('anon', 'public.cancel_event(uuid)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.cancel_event(uuid)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.cancel_event(uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.change_event_date(uuid,text,timestamptz,timestamptz)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.change_event_date(uuid,text,timestamptz,timestamptz)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.change_event_date(uuid,text,timestamptz,timestamptz)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.request_date_change_code(uuid)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.request_date_change_code(uuid)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.request_date_change_code(uuid)', 'EXECUTE'),
  'anon cannot execute organiser cancel or date-change RPCs'
);

select ok(
  not has_function_privilege('anon', 'public.close_expired_date_change_windows()', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.close_expired_date_change_windows()', 'EXECUTE')
    and has_function_privilege('service_role', 'public.close_expired_date_change_windows()', 'EXECUTE')
    and not has_function_privilege('anon', 'public.ticket_refund_state(text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.ticket_refund_state(text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.ticket_refund_state(text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.claim_transfer_start(text,boolean)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.claim_transfer_start(text,boolean)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.claim_transfer_start(text,boolean)', 'EXECUTE'),
  'anon cannot execute worker, refund-state, or claim-start reveal RPCs'
);

select ok(
  has_function_privilege('anon', 'public.claim_transfer_start(text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.claim_transfer_lookup(text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.claim_transfer_verify(text,text,text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.public_event(text,text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.event_has_date_change(uuid)', 'EXECUTE')
    and has_function_privilege('anon', 'public.resolve_share_code(text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.preview_refund_details(text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.submit_refund_details(text,text,text,text)', 'EXECUTE')
    and has_function_privilege('anon', 'public.email_change_undo(text)', 'EXECUTE'),
  'anon buyers keep execute on public checkout, ticket, claim, and undo RPCs'
);

select * from finish();
rollback;