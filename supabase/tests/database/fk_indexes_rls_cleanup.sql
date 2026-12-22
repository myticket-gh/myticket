-- P2-5: covering FK indexes and consolidated RLS keep the same access.
begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(44);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'orders'
      and indexdef ilike '%(buyer_profile_id)%'
  ),
  'orders.buyer_profile_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'tickets'
      and indexdef ilike '%(buyer_profile_id)%'
  ),
  'tickets.buyer_profile_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'tickets'
      and indexdef ilike '%(order_id)%'
      and indexdef not ilike '%where%'
  ),
  'tickets.order_id has a non-partial covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'refunds'
      and indexdef ilike '%(order_id)%'
  ),
  'refunds.order_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'ledger_entries'
      and indexdef ilike '%(account_id)%'
  ),
  'ledger_entries.account_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'ledger_entries'
      and indexdef ilike '%(journal_id)%'
  ),
  'ledger_entries.journal_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'payouts'
      and indexdef ilike '%(organizer_id)%'
  ),
  'payouts.organizer_id has a covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'ticket_transfers'
      and indexdef ilike '%(ticket_id)%'
      and indexdef not ilike '%where%'
  ),
  'ticket_transfers.ticket_id has a non-partial covering index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'payments'
      and indexdef ilike '%(order_id)%'
  ),
  'payments.order_id has a covering index'
);

select is(
  (
    select count(*)::int
    from pg_constraint con
    join pg_class c on c.oid = con.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where con.contype = 'f'
      and n.nspname = 'public'
      and not exists (
        select 1
        from pg_index i
        where i.indrelid = c.oid
          and i.indisvalid
          and i.indpred is null
          and (i.indkey::smallint[])[0:array_length(con.conkey, 1) - 1] @> con.conkey::smallint[]
          and (i.indkey::smallint[])[0:array_length(con.conkey, 1) - 1] <@ con.conkey::smallint[]
      )
  ),
  0,
  'every public foreign key has a non-partial covering index'
);

select is(
  (
    with expanded as (
      select
        p.tablename,
        r.rolname as role_name,
        cmd.cmd
      from pg_policies p
      cross join lateral unnest(p.roles) as r(rolname)
      cross join lateral (
        select unnest(
          case
            when p.cmd = 'ALL' then array['SELECT', 'INSERT', 'UPDATE', 'DELETE']
            else array[p.cmd]
          end
        ) as cmd
      ) cmd
      where p.schemaname = 'public'
        and p.permissive = 'PERMISSIVE'
    )
    select count(*)::int
    from (
      select tablename, role_name, cmd
      from expanded
      group by tablename, role_name, cmd
      having count(*) > 1
    ) dups
  ),
  0,
  'no duplicate permissive RLS policies remain for the same table, role, and command'
);

select is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public'
      and tablename = 'orders'
      and cmd = 'SELECT'
      and roles = array['authenticated']::name[]
  ),
  1,
  'orders has one authenticated SELECT policy'
);

select ok(
  (
    select qual
    from pg_policies
    where schemaname = 'public'
      and tablename = 'orders'
      and policyname = 'orders_select'
  ) like '%buyer_profile_id%'
  and (
    select qual
    from pg_policies
    where schemaname = 'public'
      and tablename = 'orders'
      and policyname = 'orders_select'
  ) like '%organizer_ids_for_profile%',
  'orders SELECT still allows the buyer or the organiser'
);

do $$ begin perform set_config('myticket.allow_publish', 'on', true); end $$;
update public.events
set status = 'published', ends_at = now() + interval '30 days'
where id = '77777777-7777-7777-7777-777777777777';

insert into public.orders (
  id, organizer_id, event_id, buyer_profile_id, status, buyer_name,
  currency, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas,
  buyer_total_pesewas, face_value_pesewas
) values (
  '99999999-9999-9999-9999-999999999991',
  '55555555-5555-5555-5555-555555555555',
  '77777777-7777-7777-7777-777777777777',
  '33333333-3333-3333-3333-333333333333',
  'paid', 'Example Buyer C',
  'GHS', 10000, 100, 50, 10150, 10000
);

insert into public.orders (
  id, organizer_id, event_id, status, buyer_name,
  currency, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas,
  buyer_total_pesewas, face_value_pesewas
) values (
  '99999999-9999-9999-9999-999999999992',
  '55555555-5555-5555-5555-555555555555',
  '77777777-7777-7777-7777-777777777777',
  'paid', 'Example Secret Buyer',
  'GHS', 10000, 100, 50, 10150, 10000
);

update public.events
set status = 'draft'
where id = '77777777-7777-7777-7777-777777777777';
do $$ begin perform set_config('myticket.allow_publish', 'off', true); end $$;

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is(
  (select count(*)::int from public.orders where id = '88888888-8888-8888-8888-888888888888'),
  1,
  'buyer C can select their own seeded order'
);

select is(
  (select count(*)::int from public.orders where id = '99999999-9999-9999-9999-999999999991'),
  1,
  'buyer C can select their paid order on organiser B'
);

select is(
  (select count(*)::int from public.orders where id = '99999999-9999-9999-9999-999999999992'),
  0,
  'buyer C cannot select another buyer order'
);

select throws_ok(
  $$ insert into public.orders (organizer_id, status) values ('44444444-4444-4444-4444-444444444444', 'held') $$,
  '42501',
  null,
  'buyer C cannot insert orders'
);

select throws_ok(
  $$ select count(*) from public.tickets $$,
  '42501',
  null,
  'authenticated cannot select tickets directly'
);

select is((select count(*)::int from public.inbox_events), 0, 'authenticated cannot read inbox_events');
select is((select count(*)::int from public.outbox_messages), 0, 'authenticated cannot read outbox_messages');

select throws_ok(
  $$ insert into public.inbox_events (provider, provider_event_id, payload)
     values ('paystack', 'evt_rls', '{}'::jsonb) $$,
  '42501',
  null,
  'authenticated cannot insert inbox_events'
);

select throws_ok(
  $$ insert into public.outbox_messages (channel, template_id, payload)
     values ('email', 'rls', '{}'::jsonb) $$,
  '42501',
  null,
  'authenticated cannot insert outbox_messages'
);

select throws_ok(
  $$ insert into public.ledger_journals (idempotency_key, kind)
     values ('rls-journal', 'refund_recorded') $$,
  '42501',
  null,
  'authenticated cannot insert ledger_journals'
);

select is(
  (select count(*)::int from public.events where id = 'a1111111-1111-4111-8111-111111111111'),
  1,
  'authenticated buyer can read a published public event'
);

select is(
  (select count(*)::int from public.ticket_tiers where id = 'b1111111-1111-4111-8111-111111111111'),
  1,
  'authenticated buyer can read tiers of a published public event'
);

select is(
  (select count(*)::int from public.events where id = 'a4444444-4444-4444-8444-444444444444'),
  0,
  'authenticated buyer cannot read a published private event'
);

select is(
  (select count(*)::int from public.events where id = '66666666-6666-6666-6666-666666666666'),
  0,
  'authenticated buyer cannot read organiser A draft event'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is(
  (select count(*)::int from public.orders where id = '88888888-8888-8888-8888-888888888888'),
  1,
  'organiser A can select their own order'
);

select is(
  (select count(*)::int from public.orders where organizer_id = '55555555-5555-5555-5555-555555555555'),
  0,
  'organiser A cannot select organiser B orders'
);

select is(
  (select count(*)::int from public.events where id = '66666666-6666-6666-6666-666666666666'),
  1,
  'organiser A can select their draft event'
);

select is(
  (select count(*)::int from public.events where id = '77777777-7777-7777-7777-777777777777'),
  0,
  'organiser A cannot select organiser B draft event'
);

select is(
  (select count(*)::int from public.events where id = 'a1111111-1111-4111-8111-111111111111'),
  1,
  'organiser A can still read their published public event'
);

select _rls_test_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2');

select is(
  (select count(*)::int from public.orders where id = '99999999-9999-9999-9999-999999999992'),
  1,
  'organiser B can select their own order'
);

select is(
  (select count(*)::int from public.orders where id = '88888888-8888-8888-8888-888888888888'),
  0,
  'organiser B cannot select organiser A orders'
);

select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is(
  (select count(*)::int from public.events where id = 'a1111111-1111-4111-8111-111111111111'),
  1,
  'anon can read a published public event'
);

select is(
  (select count(*)::int from public.events where id = '66666666-6666-6666-6666-666666666666'),
  0,
  'anon cannot read a draft event'
);

select is(
  (select count(*)::int from public.ticket_tiers where id = 'b1111111-1111-4111-8111-111111111111'),
  1,
  'anon can read tiers of a published public event'
);

select throws_ok(
  $$ select count(*) from public.orders $$,
  '42501',
  null,
  'anon cannot select orders'
);

select is((select count(*)::int from public.inbox_events), 0, 'anon cannot read inbox_events');
select is((select count(*)::int from public.outbox_messages), 0, 'anon cannot read outbox_messages');
select is((select count(*)::int from public.ledger_journals), 0, 'anon cannot read ledger_journals');

select throws_ok(
  $$ insert into public.inbox_events (provider, provider_event_id, payload)
     values ('paystack', 'evt_anon', '{}'::jsonb) $$,
  '42501',
  null,
  'anon cannot insert inbox_events'
);

select throws_ok(
  $$ insert into public.events (organizer_id, title, slug)
     values ('44444444-4444-4444-4444-444444444444', 'Anon event', 'anon-event') $$,
  '42501',
  null,
  'anon cannot insert events'
);

select throws_ok(
  $$ select count(*) from public.tickets $$,
  '42501',
  null,
  'anon cannot select tickets'
);

select * from finish();
rollback;
