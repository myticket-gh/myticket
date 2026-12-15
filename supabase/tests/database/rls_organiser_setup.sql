begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(13);

insert into public.organizer_members (organizer_id, profile_id, role)
values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'cohost')
on conflict (organizer_id, profile_id) do update set role = 'cohost';

insert into public.ticket_tiers (event_id, name, price_pesewas, quantity)
values ('66666666-6666-6666-6666-666666666666', 'General', 25000, 10);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

insert into public.guest_list_requests (event_id, holder_name, channel, contact)
values ('66666666-6666-6666-6666-666666666666', 'Nana Yeboah', 'phone', '+233201112233');

select is(
  (select count(*)::int from public.guest_list_requests where event_id = '66666666-6666-6666-6666-666666666666'),
  1,
  'owner can read a guest-list request'
);

insert into public.host_invites (event_id, channel, contact, role)
values ('66666666-6666-6666-6666-666666666666', 'phone', '+233200005512', 'gate');

select is(
  (select count(*)::int from public.host_invites where event_id = '66666666-6666-6666-6666-666666666666'),
  1,
  'owner can read a host invite'
);

insert into public.coupons (event_id, code, kind, percent_off, active)
values ('66666666-6666-6666-6666-666666666666', 'GUESTLIST', 'percent', 100, true);

select is(
  (select percent_off from public.coupons where event_id = '66666666-6666-6666-6666-666666666666' and code = 'GUESTLIST'),
  100,
  'owner can save a 100 percent coupon'
);

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is(
  (select count(*)::int from public.guest_list_requests where event_id = '66666666-6666-6666-6666-666666666666'),
  0,
  'a co-host cannot read guest-list contacts'
);

select throws_ok(
  $$ insert into public.guest_list_requests (event_id, holder_name, channel, contact)
     values ('66666666-6666-6666-6666-666666666666', 'Other', 'email', 'a@example.test') $$,
  '42501',
  null,
  'a co-host cannot add a guest-list ticket'
);

select is(
  (select count(*)::int from public.host_invites where event_id = '66666666-6666-6666-6666-666666666666'),
  0,
  'a co-host cannot read host contacts'
);

select throws_ok(
  $$ insert into public.host_invites (event_id, channel, contact, role)
     values ('66666666-6666-6666-6666-666666666666', 'email', 'a@example.test', 'gate') $$,
  '42501',
  null,
  'a co-host cannot add a host'
);

select throws_ok(
  $$ insert into public.coupons (event_id, code, kind, percent_off, active)
     values ('66666666-6666-6666-6666-666666666666', 'HALFPLUS', 'percent', 80, true) $$,
  '42501',
  null,
  'a co-host cannot save a coupon over 50 percent'
);

insert into public.event_lineup (event_id, sort_order, name, detail)
values ('66666666-6666-6666-6666-666666666666', 0, 'Ama', 'Set');

select is(
  (select count(*)::int from public.event_lineup where event_id = '66666666-6666-6666-6666-666666666666' and name = 'Ama'),
  1,
  'a co-host can save the lineup'
);

select throws_ok(
  $$ insert into public.event_days (event_id, sort_order, label, hours)
     values ('66666666-6666-6666-6666-666666666666', 1, 'Fri', '4 PM') $$,
  '42501',
  null,
  'a co-host cannot add event days'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select lives_ok(
  $$ insert into public.event_days (event_id, sort_order, label, hours)
     select '66666666-6666-6666-6666-666666666666', g, 'Day', '4 PM'
     from generate_series(0, 6) g $$,
  'owner can save seven days'
);

select throws_ok(
  $$ insert into public.event_days (event_id, sort_order, label, hours)
     values ('66666666-6666-6666-6666-666666666666', 7, 'Extra', '4 PM') $$,
  '23514',
  null,
  'an eighth day is refused'
);

select _rls_test_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2');

select is(
  (select count(*)::int from public.event_lineup where event_id = '66666666-6666-6666-6666-666666666666'),
  0,
  'another organiser cannot read the lineup'
);

select * from finish();
rollback;
