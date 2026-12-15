-- Calls the organiser guest functions as the event owner and as another organiser.
-- On the unfixed functions every call raises: public.organizer_ids_for_profile()
-- does not exist, and the guest list also reads orders.channel, which is not a column.

begin;

create or replace function pg_temp.as_user(p_uid uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end;
$$;

create or replace function pg_temp.guest_rows(p_uid uuid, p_event uuid, p_query text)
returns jsonb
language plpgsql as $$
declare
  v_rows jsonb;
begin
  perform pg_temp.as_user(p_uid);
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'holder_name', g.holder_name,
    'tier_name', g.tier_name,
    'price_pesewas', g.price_pesewas,
    'coupon_code', g.coupon_code,
    'channel', g.channel,
    'checked_in', g.checked_in_at is not null,
    'not_going', g.not_going_at is not null,
    'row_text', g::text
  ) order by g.holder_name), '[]'::jsonb)
    into v_rows
  from public.organiser_guest_list(p_event, p_query) g;
  execute 'reset role';
  return v_rows;
exception when others then
  execute 'reset role';
  return pg_catalog.jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function pg_temp.save_tier(p_uid uuid, p_event uuid, p_name text)
returns jsonb
language plpgsql as $$
declare
  v_result jsonb;
begin
  perform pg_temp.as_user(p_uid);
  v_result := public.organiser_save_tier(
    p_event, null, p_name, 5000, 25,
    '2026-12-01 00:00:00+00'::timestamptz,
    '2026-12-20 00:00:00+00'::timestamptz,
    false, 4
  );
  execute 'reset role';
  return v_result;
exception when others then
  execute 'reset role';
  return pg_catalog.jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

create or replace function pg_temp.check_in(p_uid uuid, p_event uuid, p_ticket uuid)
returns jsonb
language plpgsql as $$
declare
  v_result jsonb;
begin
  perform pg_temp.as_user(p_uid);
  v_result := public.organiser_check_in(p_event, p_ticket);
  execute 'reset role';
  return v_result;
exception when others then
  execute 'reset role';
  return pg_catalog.jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

create or replace function pg_temp.mark_out(p_uid uuid, p_event uuid, p_ticket uuid)
returns jsonb
language plpgsql as $$
declare
  v_result jsonb;
begin
  perform pg_temp.as_user(p_uid);
  v_result := public.organiser_mark_not_going(p_event, p_ticket);
  execute 'reset role';
  return v_result;
exception when others then
  execute 'reset role';
  return pg_catalog.jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

select plan(19);

-- Highlife Night belongs to organiser A. Organiser B does not.
insert into public.orders (
  id, organizer_id, event_id, status, buyer_name, buyer_phone, buyer_email,
  currency, ticket_pesewas, face_value_pesewas, coupon_code
) values
  ('c0610000-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444',
   'a1111111-1111-4111-8111-111111111111', 'paid', 'Ama Mensah', '+233540000061',
   'secret061@example.test', 'GHS', 10000, 10000, 'SUNSET'),
  ('c0610000-0000-4000-8000-000000000002', '44444444-4444-4444-4444-444444444444',
   'a1111111-1111-4111-8111-111111111111', 'paid', 'Kofi Free', '+233540000061',
   'secret061@example.test', 'GHS', 0, 0, null);

insert into public.payments (
  id, order_id, organizer_id, reference, status, amount_pesewas, currency, channel, provider, verified_at
) values (
  'c0610000-0000-4000-8000-000000000021', 'c0610000-0000-4000-8000-000000000001',
  '44444444-4444-4444-4444-444444444444', 'mt_guest_061_momo', 'verified', 10000, 'GHS', 'momo', 'paystack', now()
);

insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count, sort_order)
values (
  'c0610000-0000-4000-8000-000000000031', 'a1111111-1111-4111-8111-111111111111',
  'Guest list', 0, 20, 1, 9
);

insert into public.tickets (id, order_id, event_id, tier_id, holder_name, public_token, seq)
values
  ('c0610000-0000-4000-8000-000000000011', 'c0610000-0000-4000-8000-000000000001',
   'a1111111-1111-4111-8111-111111111111', 'b1111111-1111-4111-8111-111111111111',
   'Ama Mensah', 'paidguesttoken0001', 1),
  ('c0610000-0000-4000-8000-000000000012', 'c0610000-0000-4000-8000-000000000002',
   'a1111111-1111-4111-8111-111111111111', 'c0610000-0000-4000-8000-000000000031',
   'Kofi Free', 'freeguesttoken0001', 1);

select is(
  (
    select coalesce(rows->0->>'channel', rows->>'error')
    from pg_temp.guest_rows(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'Ama'
    ) rows
  ),
  'momo',
  'owner guest list uses the verified payment channel'
);

select is(
  (
    select coalesce(rows->0->>'coupon_code', rows->>'error')
    from pg_temp.guest_rows(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'Ama'
    ) rows
  ),
  'SUNSET',
  'owner guest list returns the coupon code'
);

select is(
  (
    select coalesce(rows->0->>'channel', rows->>'error')
    from pg_temp.guest_rows(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'Kofi'
    ) rows
  ),
  'online',
  'a guest with no payment channel is online'
);

select ok(
  (
    select jsonb_typeof(rows) = 'array'
      and not exists (
        select 1
        from pg_catalog.jsonb_array_elements(rows) item
        where item->>'row_text' ilike '%233540000061%'
           or item->>'row_text' ilike '%secret061@example.test%'
      )
    from pg_temp.guest_rows(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      ''
    ) rows
  ),
  'owner guest list does not return phone or email'
);

select is(
  (
    select coalesce(result->>'error', result->>'ok')
    from pg_temp.save_tier(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'Early bird'
    ) result
  ),
  'true',
  'owner can save a ticket type'
);

select is(
  (select max_per_order from public.ticket_tiers where event_id = 'a1111111-1111-4111-8111-111111111111' and name = 'Early bird'),
  4,
  'saved ticket type keeps the per-order limit'
);

select is(
  (
    select coalesce(result->>'error', result->>'ok')
    from pg_temp.check_in(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'c0610000-0000-4000-8000-000000000011'
    ) result
  ),
  'true',
  'owner can check a guest in'
);

select is(
  (
    select coalesce(result->>'error', result->>'already')
    from pg_temp.check_in(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'c0610000-0000-4000-8000-000000000011'
    ) result
  ),
  'true',
  'a second check-in reports already'
);

select is(
  (
    select coalesce(result->>'error', result->>'ok')
    from pg_temp.mark_out(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'c0610000-0000-4000-8000-000000000012'
    ) result
  ),
  'true',
  'owner can mark a free guest not going'
);

select is(
  (
    select coalesce(rows->0->>'not_going', rows->>'error')
    from pg_temp.guest_rows(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
      'a1111111-1111-4111-8111-111111111111',
      'Kofi'
    ) rows
  ),
  'true',
  'mark not going shows on the guest list'
);

select is(
  pg_temp.mark_out(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    'a1111111-1111-4111-8111-111111111111',
    'c0610000-0000-4000-8000-000000000011'
  )->>'error',
  'paid',
  'owner cannot mark a paid guest not going'
);

select is(
  pg_temp.guest_rows(
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'a1111111-1111-4111-8111-111111111111',
    ''
  ),
  '[]'::jsonb,
  'another organiser sees an empty guest list'
);

select is(
  pg_temp.save_tier(
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'a1111111-1111-4111-8111-111111111111',
    'Stolen tier'
  )->>'error',
  'forbidden',
  'another organiser cannot save a ticket type'
);

select is(
  pg_temp.check_in(
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'a1111111-1111-4111-8111-111111111111',
    'c0610000-0000-4000-8000-000000000011'
  )->>'error',
  'forbidden',
  'another organiser cannot check a guest in'
);

select is(
  pg_temp.mark_out(
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'a1111111-1111-4111-8111-111111111111',
    'c0610000-0000-4000-8000-000000000012'
  )->>'error',
  'forbidden',
  'another organiser cannot mark a guest not going'
);

select is(
  (select count(*)::int from public.ticket_tiers
    where event_id = 'a1111111-1111-4111-8111-111111111111' and name = 'Stolen tier'),
  0,
  'a refused save does not write a ticket type'
);

select is(
  (select count(*)::int from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in (
       'organiser_guest_list', 'organiser_save_tier',
       'organiser_check_in', 'organiser_mark_not_going'
     )
     and p.prosecdef),
  4,
  'the four functions stay security definer'
);

select is(
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'organiser_guest_list', 'organiser_save_tier',
        'organiser_check_in', 'organiser_mark_not_going'
      )
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg ~ '^search_path=(""|)$'
      )
  ),
  4,
  'the four functions keep an empty search_path'
);

select ok(
  not has_function_privilege('anon', 'public.organiser_guest_list(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.organiser_save_tier(uuid, uuid, text, integer, integer, timestamp with time zone, timestamp with time zone, boolean, integer)', 'execute')
  and not has_function_privilege('anon', 'public.organiser_check_in(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.organiser_mark_not_going(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.organiser_guest_list(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.organiser_save_tier(uuid, uuid, text, integer, integer, timestamp with time zone, timestamp with time zone, boolean, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.organiser_check_in(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.organiser_mark_not_going(uuid, uuid)', 'execute'),
  'anon cannot execute the functions and authenticated can'
);

select * from finish();
rollback;
