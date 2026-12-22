begin;
select plan(15);

select has_function(
  'public',
  'bump_rate_limit',
  array['text', 'integer', 'integer'],
  'public.bump_rate_limit(text, integer, integer) exists'
);

select ok(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'bump_rate_limit'
  ),
  'bump_rate_limit is SECURITY DEFINER'
);

select ok(
  (
    select pg_get_functiondef(p.oid) like '%search_path%''''%'
       or pg_get_functiondef(p.oid) like '%search_path TO %'
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'bump_rate_limit'
  ),
  'bump_rate_limit pins an empty search_path'
);

select ok(
  (
    select pg_get_functiondef(p.oid) like '%public.rate_limits%'
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'bump_rate_limit'
  ),
  'bump_rate_limit schema-qualifies public.rate_limits'
);

select ok(
  not has_function_privilege('anon', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE'),
  'anon cannot execute bump_rate_limit'
);

select ok(
  not has_function_privilege('authenticated', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE'),
  'authenticated cannot execute bump_rate_limit'
);

select ok(
  has_function_privilege('service_role', 'public.bump_rate_limit(text,integer,integer)', 'EXECUTE'),
  'service_role can execute bump_rate_limit'
);

set local role service_role;

select is(
  (public.bump_rate_limit('pgtap-repeat', 2, 60) ->> 'allowed')::boolean,
  true,
  'first hit is allowed'
);
select is(
  (public.bump_rate_limit('pgtap-repeat', 2, 60) ->> 'remaining')::int,
  0,
  'second hit consumes the remaining slot'
);
select is(
  (public.bump_rate_limit('pgtap-repeat', 2, 60) ->> 'allowed')::boolean,
  false,
  'third hit is denied'
);
select ok(
  (public.bump_rate_limit('pgtap-repeat', 2, 60) ->> 'retry_after_seconds')::int >= 1,
  'denied hits report retry_after_seconds of at least 1'
);

select is(
  (public.bump_rate_limit('pgtap-window', 1, 1) ->> 'allowed')::boolean,
  true,
  'windowed bucket allows the first hit'
);
select is(
  (public.bump_rate_limit('pgtap-window', 1, 1) ->> 'allowed')::boolean,
  false,
  'windowed bucket denies the second hit inside the window'
);

select pg_sleep(1.1);

select is(
  (public.bump_rate_limit('pgtap-window', 1, 1) ->> 'allowed')::boolean,
  true,
  'window reset allows a hit after expiry'
);

reset role;
set local role anon;

select throws_ok(
  $$ select public.bump_rate_limit('pgtap-anon', 1, 60) $$,
  '42501',
  null,
  'anon execute is permission denied'
);

reset role;
select * from finish();
rollback;
