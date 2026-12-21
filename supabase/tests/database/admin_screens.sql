-- 066. Admin RPCs deny anon and non-owner users. Owner needs aal2.
begin;

create or replace function _admin_as(uid uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object('sub', uid::text, 'role', 'authenticated', 'aal', aal)::text,
    true
  );
  set local role authenticated;
end;
$$;

create or replace function _admin_user(uid uuid, email text) returns void language plpgsql as $$
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    email, extensions.crypt('example-password', extensions.gen_salt('bf')), pg_catalog.now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(),
    '', '', '', ''
  );
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    uid::text, uid,
    pg_catalog.jsonb_build_object('sub', uid::text, 'email', email),
    'email', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
  );
end;
$$;

select plan(17);

select _admin_user('066a0001-0000-0000-0000-000000000001', 'owner@066.test');
select _admin_user('066a0002-0000-0000-0000-000000000002', 'buyer@066.test');

update public.profiles
set is_platform_owner = true, display_name = 'Outer Space', role = 'admin'
where user_id = '066a0001-0000-0000-0000-000000000001';

insert into public.admin_allowlist (profile_id)
select id from public.profiles where user_id = '066a0001-0000-0000-0000-000000000001'
on conflict do nothing;

insert into public.organizer_verifications (organizer_id, status, ghana_card_name, momo_account_name, submitted_at)
values ('44444444-4444-4444-4444-444444444444', 'waiting', 'KWESI ASANTE', 'KWESI ASANTE', pg_catalog.now())
on conflict (organizer_id) do update
set status = 'waiting', ghana_card_name = 'KWESI ASANTE', momo_account_name = 'KWESI ASANTE';

select ok(
  (
    select count(*) = 17
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'admin_%'
      and p.proname in (
        'admin_list_verifications',
        'admin_decide_verification',
        'admin_list_flagged_events',
        'admin_decide_flag',
        'admin_list_refund_stops',
        'admin_decide_refund_stop',
        'admin_search_users',
        'admin_open_user',
        'admin_block_user',
        'admin_list_audit',
        'admin_list_staff',
        'admin_add_staff',
        'admin_list_featured',
        'admin_decide_featured',
        'admin_list_debts',
        'admin_debt_remind',
        'admin_debt_freeze'
      )
      and p.prosecdef
  ),
  'admin screen functions are security definer'
);

select ok(
  not has_function_privilege('anon', 'public.admin_list_verifications(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_decide_verification(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_flagged_events()', 'execute')
  and not has_function_privilege('anon', 'public.admin_decide_refund_stop(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_search_users(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_audit(int)', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_staff()', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_featured()', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_debts(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_add_staff(uuid)', 'execute'),
  'anon cannot execute admin screen functions'
);

select ok(
  not has_table_privilege('anon', 'public.event_flags', 'SELECT')
  and not has_table_privilege('anon', 'public.refund_safety_stops', 'SELECT')
  and not has_table_privilege('anon', 'public.user_blocks', 'SELECT')
  and not has_table_privilege('anon', 'public.admin_staff', 'SELECT'),
  'anon cannot read admin tables'
);

set local role anon;
select throws_ok(
  $$ select public.admin_list_verifications('waiting') $$,
  '42501',
  null,
  'anon execute of admin_list_verifications is revoked'
);
reset role;

select _admin_as('066a0002-0000-0000-0000-000000000002', 'aal2');
select is(
  public.admin_list_verifications('waiting') ->> 'error',
  'forbidden',
  'a signed-in buyer cannot list verifications'
);
select is(
  public.admin_decide_refund_stop('066a0001-0000-0000-0000-000000000099', 'refund_rest') ->> 'error',
  'forbidden',
  'a signed-in buyer cannot release a refund stop'
);
select is(
  public.admin_add_staff('33333333-3333-3333-3333-333333333333') ->> 'error',
  'forbidden',
  'a signed-in buyer cannot add staff'
);

select lives_ok(
  $$ select count(*) from public.event_flags $$,
  'buyer select on event_flags does not error'
);
select is(
  (select count(*)::int from public.event_flags),
  0,
  'a buyer sees no event flags'
);

select _admin_as('066a0001-0000-0000-0000-000000000001', 'aal1');
select is(
  public.admin_list_verifications('waiting') ->> 'error',
  'mfa_required',
  'owner without aal2 cannot list verifications'
);

select _admin_as('066a0001-0000-0000-0000-000000000001', 'aal2');
select is(
  public.admin_list_verifications('waiting') ->> 'ok',
  'true',
  'owner with aal2 can list verifications'
);
select is(
  public.admin_list_staff() ->> 'support_enabled',
  'false',
  'support role stays off'
);
select is(
  public.admin_add_staff('33333333-3333-3333-3333-333333333333') ->> 'error',
  'support_later',
  'adding staff stays off until the support role ships'
);
select is(
  public.admin_decide_featured('066a0001-0000-0000-0000-000000000088', 'refuse', '') ->> 'error',
  'reason_required',
  'featured refuse needs a reason'
);

reset role;

insert into public.refund_safety_stops (id, organizer_id, title, waiting_pesewas, status)
values (
  '066a0003-0000-0000-0000-000000000003',
  '44444444-4444-4444-4444-444444444444',
  'Kasa Collective Live',
  600000,
  'waiting'
);

select _admin_as('066a0001-0000-0000-0000-000000000001', 'aal2');
select is(
  public.admin_decide_refund_stop('066a0003-0000-0000-0000-000000000003', 'keep_waiting') ->> 'payout_release',
  'false',
  'refund stop decision never turns payouts on'
);

select ok(
  not has_function_privilege('anon', 'private.admin_gate()', 'execute')
  and not has_function_privilege('authenticated', 'private.admin_gate()', 'execute'),
  'private.admin_gate is not executable by anon or authenticated'
);

select ok(
  not has_function_privilege('anon', 'private.is_platform_owner()', 'execute'),
  'anon cannot execute private.is_platform_owner'
);

select * from finish();
rollback;
