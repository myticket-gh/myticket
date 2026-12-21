-- Featured slot RLS, RPC grants, and 3-a-day city capacity.
-- Runs inside supabase test db. Does not touch a hosted database.

begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(16);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

insert into public.featured_slots (
  event_id, placement, city, start_date, end_date, status
) values (
  '66666666-6666-6666-6666-666666666666',
  'accra_homepage',
  'accra',
  '2026-12-12',
  '2026-12-18',
  'waiting_review'
);

select is(
  (select count(*)::int from public.featured_slots where event_id = '66666666-6666-6666-6666-666666666666'),
  1,
  'a member can read their featured slot'
);

select is(
  (select subtotal_pesewas from public.featured_slots where event_id = '66666666-6666-6666-6666-666666666666' limit 1),
  70000,
  'seven Accra homepage days cost GH₵ 700.00 before the payment fee'
);

select is(
  (select total_pesewas from public.featured_slots where event_id = '66666666-6666-6666-6666-666666666666' limit 1),
  71392,
  'the stored total is the 1.95% gross-up of GH₵ 700.00'
);

select _rls_test_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2');

select is(
  (select count(*)::int from public.featured_slots where event_id = '66666666-6666-6666-6666-666666666666'),
  0,
  'another organiser cannot read featured slots'
);

select throws_ok(
  $$ insert into public.featured_slots (event_id, placement, city, start_date, end_date, status)
     values ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-20', '2026-12-20', 'pending_payment') $$,
  '42501',
  null,
  'another organiser cannot insert a featured slot'
);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);

select throws_ok(
  $$ select count(*) from public.featured_slots $$,
  '42501',
  null,
  'anon has no grant on featured slots'
);

select throws_ok(
  $$ select * from public.featured_day_availability('accra_homepage', 'accra', null, '2026-12-01', '2026-12-31') $$,
  '42501',
  null,
  'anon cannot execute featured_day_availability'
);

select throws_ok(
  $$ select public.create_featured_booking(
       '66666666-6666-6666-6666-666666666666',
       'accra_homepage',
       'accra',
       null,
       '2026-12-21',
       '2026-12-21',
       'anon-featured-booking-key'
     ) $$,
  '42501',
  null,
  'anon cannot execute create_featured_booking'
);

select throws_ok(
  $$ select public.mark_featured_paid('ft_missing', 71392, 'GHS') $$,
  '42501',
  null,
  'anon cannot execute mark_featured_paid'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select throws_ok(
  $$ select public.mark_featured_paid('ft_missing', 71392, 'GHS') $$,
  '42501',
  null,
  'an organiser cannot execute mark_featured_paid'
);

-- Fill Accra homepage for 22 Dec with 3 slots, then a fourth must fail.
insert into public.featured_slots (event_id, placement, city, start_date, end_date, status)
values
  ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-22', '2026-12-22', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-22', '2026-12-22', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-22', '2026-12-22', 'active');

select throws_ok(
  $$ insert into public.featured_slots (event_id, placement, city, start_date, end_date, status)
     values ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-22', '2026-12-22', 'pending_payment') $$,
  '23514',
  'featured_full',
  'a fourth Accra homepage slot on the same day is refused'
);

-- One all-4-cities slot uses one of Accra's 3 homepage spots.
insert into public.featured_slots (event_id, placement, city, start_date, end_date, status)
values
  ('66666666-6666-6666-6666-666666666666', 'all_cities', 'accra', '2026-12-23', '2026-12-23', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-23', '2026-12-23', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-23', '2026-12-23', 'active');

select throws_ok(
  $$ insert into public.featured_slots (event_id, placement, city, start_date, end_date, status)
     values ('66666666-6666-6666-6666-666666666666', 'accra_homepage', 'accra', '2026-12-23', '2026-12-23', 'pending_payment') $$,
  '23514',
  'featured_full',
  'an all-4-cities slot counts toward Accra homepage capacity'
);

select is(
  (
    select remaining
      from public.featured_day_availability('accra_homepage', 'accra', null, '2026-12-23', '2026-12-23')
  ),
  0,
  'availability reports a full Accra homepage day'
);

select is(
  (
    select remaining
      from public.featured_day_availability('category_top', 'accra', 'music', '2026-12-23', '2026-12-23')
  ),
  3,
  'category top stays open when the homepage row is full'
);

insert into public.featured_slots (event_id, placement, city, category, start_date, end_date, status)
values
  ('66666666-6666-6666-6666-666666666666', 'category_top', 'accra', 'music', '2026-12-24', '2026-12-24', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'category_top', 'accra', 'music', '2026-12-24', '2026-12-24', 'scheduled'),
  ('66666666-6666-6666-6666-666666666666', 'category_top', 'accra', 'music', '2026-12-24', '2026-12-24', 'active');

select throws_ok(
  $$ insert into public.featured_slots (event_id, placement, city, category, start_date, end_date, status)
     values ('66666666-6666-6666-6666-666666666666', 'category_top', 'accra', 'music', '2026-12-24', '2026-12-24', 'pending_payment') $$,
  '23514',
  'featured_full',
  'a fourth category-top slot on the same day is refused'
);

select lives_ok(
  $$ select public.create_featured_booking(
       '66666666-6666-6666-6666-666666666666',
       'category_top',
       'accra',
       'music',
       '2026-12-25',
       '2026-12-27',
       'member-featured-booking-key'
     ) $$,
  'a member can create a featured booking through the RPC'
);

select * from finish();
rollback;
