begin;
select plan(9);

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is(
  (select count(*)::int from public.events where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'RLS-01 organiser A cannot select organiser B events'
);

select throws_ok(
  $$ insert into public.events (organizer_id, title, slug)
     values ('55555555-5555-5555-5555-555555555555', 'Hack', 'hack-b') $$,
  '42501',
  null,
  'RLS-02 organiser A cannot insert for organiser B'
);

select is(
  (select count(*)::int from public.orders where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'RLS-03 organiser A cannot select organiser B orders'
);

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is((select count(*)::int from public.payouts), 0, 'RLS-04 buyer cannot select payouts');
select is((select count(*)::int from public.payout_transfers), 0, 'RLS-04b buyer cannot select payout_transfers');

select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is((select count(*)::int from public.inbox_events), 0, 'RLS-05 anon cannot select inbox');
select is((select count(*)::int from public.outbox_messages), 0, 'RLS-05b anon cannot select outbox');

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

update public.profiles
set display_name = 'Hacked'
where id = '22222222-2222-2222-2222-222222222222';

select is(
  (select count(*)::int
   from public.profiles
   where id = '22222222-2222-2222-2222-222222222222'
     and display_name = 'Hacked'),
  0,
  'RLS-06 organiser A cannot update organiser B profile'
);

select throws_ok(
  $$ insert into public.audit_log (actor_type, action) values ('user', 'hack') $$,
  '42501',
  null,
  'RLS-07 authenticated direct audit insert denied'
);

select * from finish();
rollback;