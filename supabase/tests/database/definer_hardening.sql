begin;
select plan(15);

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

select * from finish();
rollback;