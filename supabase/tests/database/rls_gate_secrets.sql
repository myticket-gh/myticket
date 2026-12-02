begin;
select plan(2);

set local role anon;
select throws_ok(
  $$ select * from public.gate_link_secrets $$,
  '42501',
  null,
  'anon cannot read gate secrets'
);

set local role authenticated;
select throws_ok(
  $$ select * from public.gate_link_secrets $$,
  '42501',
  null,
  'authenticated cannot read gate secrets'
);

select * from finish();
rollback;
