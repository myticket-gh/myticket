-- Checkout money hardening: coupon lock, mismatch refunds, cancel refunds,
-- partly_refunded inventory, and unissued-ticket recovery listing.
-- Runs inside supabase test db. Does not apply hosted migrations.

begin;
select plan(27);
set local search_path = public, extensions;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'cmh-org@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into public.organizers (id, owner_profile_id, slug, display_name)
select 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', p.id, 'cmh-org', 'CMH Org'
  from public.profiles p
 where p.user_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'
on conflict (id) do nothing;

do $$ begin perform set_config('myticket.allow_publish', 'on', true); end $$;
insert into public.events (id, organizer_id, title, slug, status, visibility, starts_at, ends_at, venue_name, is_example)
values
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'CMH Night', 'cmh-night', 'published', 'public', now() + interval '3 days', now() + interval '3 days 4 hours', 'Yard', true),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c4', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'CMH Cancel', 'cmh-cancel', 'published', 'public', now() + interval '4 days', now() + interval '4 days 4 hours', 'Yard', true),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'CMH Seats', 'cmh-seats', 'published', 'public', now() + interval '5 days', now() + interval '5 days 4 hours', 'Yard', true);
do $$ begin perform set_config('myticket.allow_publish', 'off', true); end $$;

insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count)
values
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'General', 10000, 20, 1),
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c5', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c4', 'General', 10000, 20, 1),
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5', 'General', 10000, 1, 1);

insert into public.coupons (event_id, code, kind, percent_off, max_uses, active)
values ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'HOLD10', 'percent', 10, 10, true);

create temporary table cmh_ids (
  held_coupon jsonb,
  pay_coupon jsonb,
  held_mismatch jsonb,
  pay_mismatch jsonb,
  mismatch_result jsonb,
  held_paid jsonb,
  pay_paid jsonb,
  paid_result jsonb,
  held_cancel jsonb,
  pay_cancel jsonb,
  cancel_result jsonb,
  held_seats jsonb,
  pay_seats jsonb
);
insert into cmh_ids default values;

update cmh_ids set held_coupon = public.create_hold(
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3'::uuid,
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4'::uuid,
  1, 'cmh-hold-coupon-0001'
);

select ok(
  (public.apply_coupon((held_coupon->>'order_id')::uuid, 'HOLD10')->>'ok') = 'true',
  'apply_coupon still accepts a held order before payment starts'
)
from cmh_ids;

update cmh_ids set pay_coupon = public.create_payment_attempt(
  (held_coupon->>'order_id')::uuid,
  'cmh-pay-coupon-0001', 'momo', 'mtn',
  'Ama Mensah', '+233241110001', 'ama@example.test'
);

select is(
  public.apply_coupon((held_coupon->>'order_id')::uuid, 'HOLD10')->>'error',
  'not_active',
  'apply_coupon rejects an order already in pending_payment'
)
from cmh_ids;

select is(
  (select coupon_code from public.orders where id = (held_coupon->>'order_id')::uuid),
  'HOLD10',
  'pending_payment reject leaves the already-applied coupon in place'
)
from cmh_ids;

-- Case B: mismatch is terminal. A later correct amount must not mark paid.
update cmh_ids set held_mismatch = public.create_hold(
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3'::uuid,
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4'::uuid,
  1, 'cmh-hold-mismatch-0001'
);
update cmh_ids set pay_mismatch = public.create_payment_attempt(
  (held_mismatch->>'order_id')::uuid,
  'cmh-pay-mismatch-0001', 'momo', 'mtn',
  'Ama Mensah', '+233241110002', 'ama2@example.test'
);
update cmh_ids set mismatch_result = public.mark_order_paid(pay_mismatch->>'reference', 1, 'GHS');

select is(mismatch_result->>'result', 'amount_mismatch', 'wrong amount stays amount_mismatch')
from cmh_ids;
select is((mismatch_result->>'refund_pesewas')::int, 1, 'amount_mismatch returns the paid amount as refund_pesewas')
from cmh_ids;
select ok(
  exists (
    select 1 from public.refunds r
    join public.payments p on p.id = r.payment_id
    where p.reference = (select pay_mismatch->>'reference' from cmh_ids)
      and r.reason = 'amount_mismatch'
      and r.amount_pesewas = 1
  ),
  'amount_mismatch records a refund row for the paid amount'
);
select is(
  (select status from public.payments where reference = (select pay_mismatch->>'reference' from cmh_ids)),
  'refund_due',
  'amount_mismatch moves the payment out of pending'
);
select is(
  public.mark_order_paid((select pay_mismatch->>'reference' from cmh_ids), 1, 'GHS')->>'result',
  'duplicate_noop',
  'amount_mismatch replay returns duplicate_noop'
);
select ok(
  (public.mark_order_paid((select pay_mismatch->>'reference' from cmh_ids), 1, 'GHS')->>'refund_pesewas') is null,
  'amount_mismatch replay does not return refund_pesewas'
);
select is(
  public.mark_order_paid(
    (select pay_mismatch->>'reference' from cmh_ids),
    (select (pay_mismatch->>'amount_pesewas')::int from cmh_ids),
    'GHS'
  )->>'result',
  'duplicate_noop',
  'a correct amount after mismatch stays duplicate_noop'
);
select is(
  (select status from public.orders where id = (select (held_mismatch->>'order_id')::uuid from cmh_ids)),
  'pending_payment',
  'a correct amount after mismatch does not mark the order paid'
);
select is(
  (select count(*)::int from public.refunds r
    join public.payments p on p.id = r.payment_id
   where p.reference = (select pay_mismatch->>'reference' from cmh_ids)),
  1,
  'mismatch replay does not insert a second refund'
);

-- Case A: a verified payment ignores a later wrong amount.
update cmh_ids set held_paid = public.create_hold(
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3'::uuid,
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4'::uuid,
  1, 'cmh-hold-paid-000001'
);
update cmh_ids set pay_paid = public.create_payment_attempt(
  (held_paid->>'order_id')::uuid,
  'cmh-pay-paid-000001', 'momo', 'mtn',
  'Ama Mensah', '+233241110007', 'ama7@example.test'
);
update cmh_ids set paid_result = public.mark_order_paid(
  pay_paid->>'reference',
  (pay_paid->>'amount_pesewas')::int,
  'GHS'
);
select is(paid_result->>'result', 'paid', 'correct amount marks the order paid')
from cmh_ids;
select is(
  public.mark_order_paid((select pay_paid->>'reference' from cmh_ids), 1, 'GHS')->>'result',
  'duplicate_noop',
  'wrong amount after verified payment returns duplicate_noop'
);
select is(
  (select count(*)::int from public.refunds r
    join public.payments p on p.id = r.payment_id
   where p.reference = (select pay_paid->>'reference' from cmh_ids)),
  0,
  'wrong amount after verified payment inserts no refund'
);
select is(
  (select status from public.orders where id = (select (held_paid->>'order_id')::uuid from cmh_ids)),
  'paid',
  'wrong amount after verified payment leaves the order paid'
);

update cmh_ids set held_cancel = public.create_hold(
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c4'::uuid,
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c5'::uuid,
  1, 'cmh-hold-cancel-0001'
);
update cmh_ids set pay_cancel = public.create_payment_attempt(
  (held_cancel->>'order_id')::uuid,
  'cmh-pay-cancel-0001', 'momo', 'mtn',
  'Kojo Mensah', '+233241110003', 'kojo@example.test'
);
update public.events set status = 'cancelled' where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c4';
update cmh_ids set cancel_result = public.mark_order_paid(
  pay_cancel->>'reference',
  (pay_cancel->>'amount_pesewas')::int,
  'GHS'
);

select is(cancel_result->>'result', 'late_refund', 'cancelled event payment is refunded')
from cmh_ids;
select is((cancel_result->>'includes_fees')::boolean, true, 'cancelled event refund includes fees')
from cmh_ids;
select is(
  (cancel_result->>'refund_pesewas')::int,
  (pay_cancel->>'amount_pesewas')::int,
  'cancelled event refunds the full buyer_total_pesewas'
)
from cmh_ids;

insert into public.orders (
  id, organizer_id, event_id, status, buyer_name, buyer_phone, currency,
  ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas, face_value_pesewas, outcome
) values (
  'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c5',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5',
  'partly_refunded', 'Partial Buyer', '+233241110004', 'GHS',
  10000, 500, 464, 10964, 10000, 'paid'
);
insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas)
values ('c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c5', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6', 1, 10000, 1, 10000, 500);
insert into public.tickets (order_id, event_id, tier_id, holder_name, public_token, public_key, revocation, seq)
values ('c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c5', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6', 'Partial Buyer', 'cmhpartialtoken0001', 'cmh-partial-key', 0, 0);

select is(
  public.create_hold(
    'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5'::uuid,
    'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6'::uuid,
    1, 'cmh-hold-seats-0001'
  )->>'error',
  'sold_out',
  'create_hold counts live partly_refunded seats as sold out'
);

insert into public.orders (
  id, organizer_id, event_id, hold_id, status, buyer_name, buyer_phone, currency,
  ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas, face_value_pesewas
) values (
  'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c6',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5',
  null, 'pending_payment', 'Late Buyer', '+233241110008', 'GHS',
  10000, 500, 464, 10964, 10000
);
insert into public.ticket_holds (id, event_id, tier_id, quantity, expires_at, status, idempotency_key, order_id)
values (
  'c7c7c7c7-c7c7-c7c7-c7c7-c7c7c7c7c7c7',
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5',
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6',
  1, now() + interval '10 minutes', 'active', 'cmh-hold-seats-late1',
  'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c6'
);
update public.orders set hold_id = 'c7c7c7c7-c7c7-c7c7-c7c7-c7c7c7c7c7c7'
 where id = 'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c6';
insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas)
values ('c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c6', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6', 1, 10000, 1, 10000, 500);
insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
values (
  'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c6',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'mt_cmh_seats_late_0001', 'pending', 10964, 'GHS'
);

select is(
  public.mark_order_paid('mt_cmh_seats_late_0001', 10964, 'GHS')->>'result',
  'late_refund',
  'partly_refunded live seats still count against tier capacity'
);

update public.ticket_holds
   set status = 'expired'
 where id = 'c7c7c7c7-c7c7-c7c7-c7c7-c7c7c7c7c7c7';
update public.tickets
   set voided_at = now()
 where order_id = 'c5c5c5c5-c5c5-c5c5-c5c5-c5c5c5c5c5c5';

select ok(
  (public.create_hold(
    'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c5'::uuid,
    'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c6'::uuid,
    1, 'cmh-hold-seats-0002'
  )->>'ok') = 'true',
  'fully voided partly_refunded seats free tier capacity'
);

insert into public.orders (
  id, organizer_id, event_id, status, buyer_name, buyer_phone, currency,
  ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas, face_value_pesewas, outcome, created_at
) values (
  'c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c6',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3',
  'paid', 'Unissued Buyer', '+233241110006', 'GHS',
  10000, 500, 464, 10964, 10000, 'paid', now() - interval '2 minutes'
);
insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas)
values ('c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c6', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4', 1, 10000, 1, 10000, 500);
insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
values (
  'c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c6',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'mt_cmh_unissued_0001', 'verified', 10964, 'GHS', now() - interval '2 minutes'
);

insert into public.orders (
  id, organizer_id, event_id, status, buyer_name, buyer_phone, currency,
  ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas, face_value_pesewas, outcome, created_at
) values (
  'c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c7',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3',
  'paid', 'Fresh Buyer', '+233241110009', 'GHS',
  10000, 500, 464, 10964, 10000, 'paid', now()
);
insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas)
values ('c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c7', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c4c4', 1, 10000, 1, 10000, 500);
insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
values (
  'c6c6c6c6-c6c6-c6c6-c6c6-c6c6c6c6c6c7',
  'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2',
  'mt_cmh_unissued_fresh', 'verified', 10964, 'GHS', now()
);

select ok(
  exists (
    select 1 from public.list_unissued_paid_refs(50) listed
    where listed.reference = 'mt_cmh_unissued_0001'
  ),
  'list_unissued_paid_refs returns a paid order that still has no tickets'
);
select ok(
  not exists (
    select 1 from public.list_unissued_paid_refs(50) listed
    where listed.reference = 'mt_cmh_unissued_fresh'
  ),
  'list_unissued_paid_refs skips paid orders still inside the 30s grace window'
);

select ok(
  not has_function_privilege('anon', 'public.list_unissued_paid_refs(integer)', 'EXECUTE'),
  'anon cannot execute list_unissued_paid_refs'
);
select ok(
  not has_function_privilege('authenticated', 'public.list_unissued_paid_refs(integer)', 'EXECUTE'),
  'authenticated cannot execute list_unissued_paid_refs'
);
select ok(
  has_function_privilege('service_role', 'public.list_unissued_paid_refs(integer)', 'EXECUTE'),
  'service_role can execute list_unissued_paid_refs'
);

select * from finish();
rollback;
