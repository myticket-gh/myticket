begin;

select plan(1);

select ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'cancel_event'
  ),
  'cancel_event exists for the organiser'
);

select * from finish();
rollback;
