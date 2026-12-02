begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

-- Seed rows for organiser B visible only to B (using superuser for setup)
set local role postgres;

insert into public.payouts (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbbb9', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.payout_accounts (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba0', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.payout_holds (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba1', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.organizer_debts (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba2', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.ledger_accounts (id, organizer_id, kind)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba3', '55555555-5555-5555-5555-555555555555', 'organizer_payable')
on conflict (id) do nothing;

insert into public.payments (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba4', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.payout_transfers (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba5', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.organizer_verifications (organizer_id)
values ('55555555-5555-5555-5555-555555555555')
on conflict (organizer_id) do nothing;

insert into public.organizer_identities (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba6', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

insert into public.cohost_roles (id, organizer_id)
values ('aaaaaaaa-bbbb-bbbb-bbbb-bbbbbbbbbba7', '55555555-5555-5555-5555-555555555555')
on conflict (id) do nothing;

select plan(16);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is(
  (select count(*)::int from public.payouts where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B payouts'
);
select is(
  (select count(*)::int from public.payout_accounts where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B payout_accounts'
);
select is(
  (select count(*)::int from public.payout_holds where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B payout_holds'
);
select is(
  (select count(*)::int from public.organizer_debts where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizer_debts'
);
select is(
  (select count(*)::int from public.ledger_accounts where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B ledger_accounts'
);
select is(
  (select count(*)::int from public.payments where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B payments'
);
select is(
  (select count(*)::int from public.payout_transfers where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B payout_transfers'
);

select throws_ok(
  $$ insert into public.payouts (organizer_id) values ('55555555-5555-5555-5555-555555555555') $$,
  '42501',
  null,
  'organiser A cannot insert payout for organiser B'
);
select throws_ok(
  $$ insert into public.payments (organizer_id) values ('55555555-5555-5555-5555-555555555555') $$,
  '42501',
  null,
  'organiser A cannot insert payment for organiser B'
);

select is(
  (select count(*)::int from public.organizers where id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizers row'
);
select is(
  (select count(*)::int from public.organizer_members where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizer_members'
);
select is(
  (select count(*)::int from public.organizer_verifications where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizer_verifications'
);
select is(
  (select count(*)::int from public.cohost_roles where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B cohost_roles'
);
select is(
  (select count(*)::int from public.free_pack_usage where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B free_pack_usage'
);
select is(
  (select count(*)::int from public.organizer_free_ticket_packs where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizer_free_ticket_packs'
);
select is(
  (select count(*)::int from public.organizer_identities where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot read organiser B organizer_identities'
);

select * from finish();
rollback;