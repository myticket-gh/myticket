-- 016b. A bigint overflow in the capacity product must not abort the minute tick.
-- Two int4-max tiers: sum(quantity) * sum(price) does not fit in bigint.
begin;
select plan(4);

update public.payout_release_controls
set limit_auto_approve_enabled = true
where id = 1;

insert into public.events (id, organizer_id, title, slug, status)
values (
  'a16b0001-0001-4001-8001-000000000001',
  '44444444-4444-4444-4444-444444444444',
  'Huge capacity',
  'huge-capacity-016b',
  'draft'::public.event_status
);

insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
  (
    'a16b0002-0002-4002-8002-000000000002',
    'a16b0001-0001-4001-8001-000000000001',
    'A',
    2147483647,
    2147483647
  ),
  (
    'a16b0003-0003-4003-8003-000000000003',
    'a16b0001-0001-4001-8001-000000000001',
    'B',
    2147483647,
    2147483647
  );

insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas)
values (
  'a16b0004-0004-4004-8004-000000000004',
  '44444444-4444-4444-4444-444444444444',
  'a16b0001-0001-4001-8001-000000000001',
  800000
);

create temp table _limit_auto_tick (result jsonb);

select lives_ok(
  $$insert into _limit_auto_tick select public.auto_approve_limit_requests(5)$$,
  'huge capacity times price does not abort the tick'
);

select is(
  (select status from public.limit_requests where id = 'a16b0004-0004-4004-8004-000000000004'),
  'pending',
  'huge capacity request stays pending'
);

select ok(
  (select status from public.limit_requests where id = 'a16b0004-0004-4004-8004-000000000004')
    is distinct from 'declined',
  'huge capacity request is not declined'
);

select ok(
  coalesce((
    select exists (
      select 1
      from jsonb_array_elements(result -> 'pending') elem
      where elem ->> 'id' = 'a16b0004-0004-4004-8004-000000000004'
        and elem -> 'reasons' ? 'above_capacity'
    )
    from _limit_auto_tick
  ), false),
  'overflow is recorded as above_capacity'
);

select * from finish();
rollback;
