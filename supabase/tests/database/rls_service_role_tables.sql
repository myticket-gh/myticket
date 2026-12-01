begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(6);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is((select count(*)::int from public.rate_limits), 0, 'authenticated cannot read rate_limits');
select throws_ok(
  $$ insert into public.rate_limits (key, action, window_start, count)
     values ('k', 'demo', now(), 1) $$,
  '42501',
  null,
  'authenticated cannot write rate_limits'
);

select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is((select count(*)::int from public.rate_limits), 0, 'anon cannot read rate_limits');

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is((select count(*)::int from public.worker_heartbeats), 0, 'authenticated cannot read worker_heartbeats');
select throws_ok(
  $$ insert into public.worker_heartbeats (source) values ('minute_worker') $$,
  '42501',
  null,
  'authenticated cannot write worker_heartbeats'
);

select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is((select count(*)::int from public.worker_heartbeats), 0, 'anon cannot read worker_heartbeats');

select * from finish();
rollback;