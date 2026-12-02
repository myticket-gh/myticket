begin;
select plan(8);

-- A paid row is refused unless the event is on sale. Publish for the insert, then put the draft back.
-- The publish guard allows these two status updates only for this transaction.
do $$ begin perform set_config('myticket.allow_publish', 'on', true); end $$;
update public.events
set status = 'published', ends_at = now() + interval '30 days'
where id = '77777777-7777-7777-7777-777777777777';

insert into public.orders (
  id, organizer_id, event_id, status, buyer_name, buyer_phone, buyer_email,
  face_value_pesewas, buyer_total_pesewas
) values (
  '99999999-9999-9999-9999-999999999999',
  '55555555-5555-5555-5555-555555555555',
  '77777777-7777-7777-7777-777777777777',
  'paid', 'Example Secret Buyer', '+233200000099', 'secret-b@example.test',
  10000, 10964
);

insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
values (
  '99999999-9999-9999-9999-999999999999',
  '55555555-5555-5555-5555-555555555555',
  'mt_secret_b', 'verified', 10964, 'GHS'
);

insert into public.coupons (event_id, code, kind, percent_off, active)
values ('77777777-7777-7777-7777-777777777777', 'SECRET', 'percent', 10, true);

insert into public.organizer_free_ticket_packs (organizer_id, event_id, pack_size, tickets_bought, status)
values ('55555555-5555-5555-5555-555555555555', '77777777-7777-7777-7777-777777777777', 50, 50, 'paid');

update public.events
set status = 'draft'
where id = '77777777-7777-7777-7777-777777777777';

update public.events
set status = 'published', visibility = 'public', is_example = true
where id = '66666666-6666-6666-6666-666666666666';
do $$ begin perform set_config('myticket.allow_publish', 'off', true); end $$;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is(
  (select count(*)::int from public.payments where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot select organiser B payments'
);

select is(
  (select count(*)::int from public.coupons where code = 'SECRET'),
  0,
  'organiser A cannot select organiser B coupons'
);

select is(
  (select count(*)::int from public.organizer_free_ticket_packs where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot select organiser B free-ticket packs'
);

select is(
  (select count(*)::int from public.orders where id = '99999999-9999-9999-9999-999999999999'),
  0,
  'organiser A cannot select organiser B sales order'
);

select throws_ok(
  $$ select buyer_phone from public.orders limit 1 $$,
  '42501',
  null,
  'organiser cannot read guest phone numbers'
);

select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is(
  (select count(*)::int from public.events where id = '66666666-6666-6666-6666-666666666666'),
  1,
  'anon can read a published public example event'
);

select is(
  (select count(*)::int from public.events where id = '77777777-7777-7777-7777-777777777777'),
  0,
  'anon cannot read a draft event'
);

select ok(
  not has_function_privilege('anon', 'public.create_hold(uuid,uuid,int,text)', 'execute'),
  'anon cannot execute create_hold'
);

select * from finish();
rollback;
