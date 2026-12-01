-- Slice 1: event checkout columns, locked money functions, public read of published events.
-- Money changes go through private.* only. Anon cannot execute them.

alter table public.organizers
  add column if not exists whatsapp_contact text,
  add column if not exists logo_url text,
  add column if not exists sales_cap_pesewas int not null default 300000,
  add column if not exists payout_ready boolean not null default false;

alter table public.events
  add column if not exists ends_at timestamptz,
  add column if not exists venue_name text,
  add column if not exists description text,
  add column if not exists poster_url text,
  add column if not exists is_example boolean not null default false,
  add column if not exists visibility text not null default 'public',
  add column if not exists private_key text,
  add column if not exists free_ticket_allowance int not null default 100,
  add column if not exists whatsapp_sales boolean not null default true,
  add column if not exists published_at timestamptz;

alter table public.events drop constraint if exists events_visibility_chk;
alter table public.events
  add constraint events_visibility_chk check (visibility in ('public', 'private'));

create unique index if not exists events_slug_unique on public.events (slug);

do $$ begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ticket_tiers' and column_name = 'price_cents'
  ) then
    alter table public.ticket_tiers rename column price_cents to price_pesewas;
  end if;
end $$;

alter table public.ticket_tiers
  add column if not exists quantity int not null default 0,
  add column if not exists admits_count int not null default 1,
  add column if not exists sort_order int not null default 0;

alter table public.ticket_tiers drop constraint if exists ticket_tiers_admits_chk;
alter table public.ticket_tiers
  add constraint ticket_tiers_admits_chk check (admits_count >= 1 and admits_count <= 10);

alter table public.ticket_holds
  add column if not exists tier_id uuid references public.ticket_tiers (id),
  add column if not exists quantity int not null default 1,
  add column if not exists expires_at timestamptz,
  add column if not exists status text not null default 'active',
  add column if not exists idempotency_key text,
  add column if not exists order_id uuid,
  add column if not exists extended_count int not null default 0;

create unique index if not exists ticket_holds_idempotency_key
  on public.ticket_holds (idempotency_key) where idempotency_key is not null;

create index if not exists ticket_holds_tier_active_idx
  on public.ticket_holds (tier_id) where status = 'active';

alter table public.orders
  add column if not exists event_id uuid references public.events (id),
  add column if not exists hold_id uuid,
  add column if not exists status text not null default 'held',
  add column if not exists buyer_name text,
  add column if not exists buyer_phone text,
  add column if not exists buyer_email text,
  add column if not exists currency text not null default 'GHS',
  add column if not exists ticket_pesewas int not null default 0,
  add column if not exists booking_fee_pesewas int not null default 0,
  add column if not exists payment_fee_pesewas int not null default 0,
  add column if not exists buyer_total_pesewas int not null default 0,
  add column if not exists coupon_code text,
  add column if not exists idempotency_key text,
  add column if not exists face_value_pesewas int not null default 0,
  add column if not exists outcome text;

create unique index if not exists orders_idempotency_key
  on public.orders (idempotency_key) where idempotency_key is not null;

create index if not exists orders_event_status_idx on public.orders (event_id, status);
create index if not exists orders_organizer_status_idx on public.orders (organizer_id, status);

alter table public.order_items
  add column if not exists tier_id uuid references public.ticket_tiers (id),
  add column if not exists quantity int not null default 1,
  add column if not exists unit_price_pesewas int not null default 0,
  add column if not exists admits_count int not null default 1,
  add column if not exists line_ticket_pesewas int not null default 0,
  add column if not exists line_booking_fee_pesewas int not null default 0;

create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_tier_idx on public.order_items (tier_id);

alter table public.payments
  add column if not exists reference text,
  add column if not exists idempotency_key text,
  add column if not exists status text not null default 'pending',
  add column if not exists amount_pesewas int,
  add column if not exists currency text not null default 'GHS',
  add column if not exists channel text,
  add column if not exists network text,
  add column if not exists provider text not null default 'paystack',
  add column if not exists verified_at timestamptz,
  add column if not exists provider_event_id text,
  add column if not exists refund_pesewas int,
  add column if not exists refund_includes_fees boolean;

create unique index if not exists payments_reference_key
  on public.payments (reference) where reference is not null;

create index if not exists payments_pending_idx
  on public.payments (created_at) where status = 'pending';

alter table public.coupons
  add column if not exists code text,
  add column if not exists kind text,
  add column if not exists percent_off int,
  add column if not exists amount_off_pesewas int,
  add column if not exists max_uses int,
  add column if not exists uses int not null default 0,
  add column if not exists expires_at timestamptz,
  add column if not exists active boolean not null default true;

create unique index if not exists coupons_event_code
  on public.coupons (event_id, code) where code is not null;

alter table public.organizer_free_ticket_packs
  add column if not exists event_id uuid references public.events (id),
  add column if not exists pack_size int,
  add column if not exists tickets_bought int not null default 0,
  add column if not exists tickets_used int not null default 0,
  add column if not exists price_pesewas int not null default 0,
  add column if not exists buyer_total_pesewas int not null default 0,
  add column if not exists status text not null default 'recorded';

alter table public.payout_accounts
  add column if not exists kind text,
  add column if not exists account_number text,
  add column if not exists bank_code text,
  add column if not exists account_name text,
  add column if not exists network text,
  add column if not exists recipient_code text,
  add column if not exists test_mode boolean not null default true,
  add column if not exists status text not null default 'pending';

alter table public.refunds
  add column if not exists payment_id uuid references public.payments (id),
  add column if not exists amount_pesewas int,
  add column if not exists includes_fees boolean not null default false,
  add column if not exists reason text,
  add column if not exists status text not null default 'recorded';

comment on column public.orders.buyer_phone is
  'Guest phone. Organiser and anon roles cannot select this column.';
comment on column public.orders.buyer_email is
  'Guest email. Organiser and anon roles cannot select this column.';

-- A table-level GRANT covers every column, including ones added later.
-- Replace it with an explicit column list so phone and email stay off organiser screens.
revoke select, insert, update, delete on public.orders from authenticated, anon;
grant select (
  id, organizer_id, buyer_profile_id, event_id, hold_id, status, buyer_name,
  currency, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas,
  buyer_total_pesewas, coupon_code, idempotency_key, face_value_pesewas, outcome, created_at
) on public.orders to authenticated;

-- Published public events are readable without an account. Drafts stay hidden.
create policy events_select_published on public.events
  for select to anon, authenticated
  using (status = 'published' and visibility = 'public');

create policy ticket_tiers_select_published on public.ticket_tiers
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = ticket_tiers.event_id
        and e.status = 'published'
        and e.visibility = 'public'
    )
  );

create policy coupons_insert_member on public.coupons
  for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = coupons.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

create policy coupons_update_member on public.coupons
  for update to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = coupons.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  )
  with check (
    exists (
      select 1 from public.events e
      where e.id = coupons.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

-- Locked money functions -------------------------------------------------------

create or replace function private.create_hold(
  p_event_id uuid,
  p_tier_id uuid,
  p_quantity int,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_event public.events%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_held int;
  v_paid int;
  v_people int;
  v_quote jsonb;
  v_face int;
  v_cap int;
  v_committed int;
  v_hold_id uuid;
  v_order_id uuid;
  v_expires timestamptz;
  v_total int;
  v_status text;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception 'quantity must be between 1 and 10' using errcode = '22023';
  end if;

  select h.id, h.order_id, h.expires_at, o.buyer_total_pesewas, o.status
    into v_hold_id, v_order_id, v_expires, v_total, v_status
  from public.ticket_holds h
  join public.orders o on o.id = h.order_id
  where h.idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'hold_id', v_hold_id, 'order_id', v_order_id,
      'expires_at', v_expires, 'buyer_total_pesewas', v_total, 'status', v_status
    );
  end if;

  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  -- Same lock order every time: organiser, then event, then tier.
  perform 1 from public.organizers where id = v_org for update;
  select * into v_event from public.events where id = p_event_id for update;
  select * into v_tier from public.ticket_tiers
    where id = p_tier_id and event_id = p_event_id for update;

  if v_tier.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_event.status <> 'published' or v_event.visibility is null then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;

  v_people := p_quantity * v_tier.admits_count;
  if v_people > 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_people');
  end if;

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = p_tier_id and h.status = 'active' and h.expires_at > now();

  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = p_tier_id and o.status = 'paid';

  if v_tier.quantity - v_held - v_paid < p_quantity then
    return jsonb_build_object('ok', false, 'error', 'sold_out', 'available', greatest(v_tier.quantity - v_held - v_paid, 0));
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_tier.price_pesewas,
    'quantity', p_quantity,
    'admits_count', v_tier.admits_count
  )));
  v_face := (v_quote->>'ticket_pesewas')::int;

  select o.sales_cap_pesewas into v_cap from public.organizers o where o.id = v_org;
  select coalesce(sum(ord.face_value_pesewas), 0) into v_committed
  from public.orders ord
  where ord.organizer_id = v_org
    and (
      ord.status = 'paid'
      or (
        ord.status in ('held', 'pending_payment')
        and exists (
          select 1 from public.ticket_holds h
          where h.id = ord.hold_id and h.status = 'active' and h.expires_at > now()
        )
      )
    );

  if v_face > 0 and v_committed + v_face > coalesce(v_cap, 300000) then
    return jsonb_build_object('ok', false, 'error', 'sales_cap');
  end if;

  insert into public.orders (
    organizer_id, event_id, status, currency,
    ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas,
    face_value_pesewas, idempotency_key
  ) values (
    v_org, p_event_id, 'held', 'GHS',
    v_face,
    (v_quote->>'booking_fee_pesewas')::int,
    (v_quote->>'payment_fee_pesewas')::int,
    (v_quote->>'buyer_total_pesewas')::int,
    v_face, p_idempotency_key
  ) returning id into v_order_id;

  insert into public.ticket_holds (
    event_id, tier_id, quantity, expires_at, status, idempotency_key, order_id
  ) values (
    p_event_id, p_tier_id, p_quantity, now() + interval '10 minutes', 'active',
    p_idempotency_key, v_order_id
  ) returning id, expires_at into v_hold_id, v_expires;

  update public.orders set hold_id = v_hold_id where id = v_order_id;

  insert into public.order_items (
    order_id, tier_id, quantity, unit_price_pesewas, admits_count,
    line_ticket_pesewas, line_booking_fee_pesewas
  ) values (
    v_order_id, p_tier_id, p_quantity, v_tier.price_pesewas, v_tier.admits_count,
    v_face, (v_quote->>'booking_fee_pesewas')::int
  );

  return jsonb_build_object(
    'ok', true, 'replay', false, 'hold_id', v_hold_id, 'order_id', v_order_id,
    'expires_at', v_expires, 'buyer_total_pesewas', (v_quote->>'buyer_total_pesewas')::int,
    'quote', v_quote
  );
exception
  when unique_violation then
    select h.id, h.order_id, h.expires_at, o.buyer_total_pesewas, o.status
      into v_hold_id, v_order_id, v_expires, v_total, v_status
    from public.ticket_holds h
    join public.orders o on o.id = h.order_id
    where h.idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'ok', true, 'replay', true, 'hold_id', v_hold_id, 'order_id', v_order_id,
      'expires_at', v_expires, 'buyer_total_pesewas', v_total, 'status', v_status
    );
end;
$$;

create or replace function private.expire_checkout_holds()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_holds int;
begin
  update public.ticket_holds
  set status = 'expired'
  where status = 'active' and expires_at is not null and expires_at <= now();
  get diagnostics v_holds = row_count;

  update public.orders o
  set status = 'expired'
  where o.status = 'held'
    and exists (
      select 1 from public.ticket_holds h
      where h.id = o.hold_id and h.status = 'expired'
    );
  return v_holds;
end;
$$;

create or replace function private.extend_hold(p_hold_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hold public.ticket_holds%rowtype;
begin
  select * into v_hold from public.ticket_holds where id = p_hold_id for update;
  if v_hold.id is null or v_hold.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'not_active');
  end if;
  if v_hold.extended_count > 0 then
    return jsonb_build_object('ok', false, 'error', 'already_extended', 'expires_at', v_hold.expires_at);
  end if;
  if v_hold.expires_at > now() + interval '2 minutes' then
    return jsonb_build_object('ok', false, 'error', 'not_yet', 'expires_at', v_hold.expires_at);
  end if;
  update public.ticket_holds
  set expires_at = now() + interval '10 minutes', extended_count = 1
  where id = p_hold_id
  returning expires_at into v_hold.expires_at;
  return jsonb_build_object('ok', true, 'expires_at', v_hold.expires_at);
end;
$$;

create or replace function private.apply_coupon(p_order_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_coupon public.coupons%rowtype;
  v_quote jsonb;
  v_bps int := 0;
  v_fixed int := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null or v_order.status not in ('held', 'pending_payment') then
    return jsonb_build_object('ok', false, 'error', 'not_active');
  end if;
  select * into v_item from public.order_items where order_id = p_order_id limit 1;
  select * into v_coupon from public.coupons
    where event_id = v_order.event_id and upper(code) = upper(trim(p_code))
    for update;
  if v_coupon.id is null or v_coupon.active is not true then
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if v_coupon.expires_at is not null and v_coupon.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_coupon.max_uses is not null and v_coupon.uses >= v_coupon.max_uses then
    return jsonb_build_object('ok', false, 'error', 'used_up');
  end if;

  if v_coupon.kind = 'percent' then
    v_bps := least(10000, greatest(0, coalesce(v_coupon.percent_off, 0) * 100));
  elsif v_coupon.kind = 'fixed' then
    v_fixed := greatest(0, coalesce(v_coupon.amount_off_pesewas, 0));
  else
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_item.unit_price_pesewas,
    'quantity', v_item.quantity,
    'admits_count', v_item.admits_count,
    'discount_bps', v_bps,
    'discount_pesewas', v_fixed
  )));

  update public.orders set
    ticket_pesewas = (v_quote->>'ticket_pesewas')::int,
    booking_fee_pesewas = (v_quote->>'booking_fee_pesewas')::int,
    payment_fee_pesewas = (v_quote->>'payment_fee_pesewas')::int,
    buyer_total_pesewas = (v_quote->>'buyer_total_pesewas')::int,
    face_value_pesewas = (v_quote->>'ticket_pesewas')::int,
    coupon_code = upper(trim(p_code))
  where id = p_order_id;

  update public.order_items set
    line_ticket_pesewas = (v_quote->>'ticket_pesewas')::int,
    line_booking_fee_pesewas = (v_quote->>'booking_fee_pesewas')::int
  where id = v_item.id;

  return jsonb_build_object('ok', true, 'quote', v_quote, 'code', upper(trim(p_code)));
end;
$$;

create or replace function private.create_payment_attempt(
  p_order_id uuid,
  p_idempotency_key text,
  p_channel text,
  p_network text,
  p_buyer_name text,
  p_buyer_phone text,
  p_buyer_email text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_hold public.ticket_holds%rowtype;
  v_payment public.payments%rowtype;
  v_reference text;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_channel not in ('momo', 'card') then
    return jsonb_build_object('ok', false, 'error', 'bad_channel');
  end if;
  if p_buyer_name is null or length(trim(p_buyer_name)) < 1 or length(trim(p_buyer_name)) > 60
     or trim(p_buyer_name) !~ '[[:alnum:]]' then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if p_buyer_phone is null or p_buyer_phone !~ '^\+233[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;
  if p_buyer_email is null or position('@' in p_buyer_email) < 2 then
    return jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_order.buyer_total_pesewas = 0 then
    return jsonb_build_object('ok', false, 'error', 'use_free_claim');
  end if;

  select * into v_payment from public.payments
    where order_id = p_order_id and status = 'pending'
    order by created_at desc limit 1;
  if v_payment.id is not null then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'reference', v_payment.reference,
      'amount_pesewas', v_payment.amount_pesewas, 'channel', v_payment.channel
    );
  end if;

  select * into v_payment from public.payments where idempotency_key = p_idempotency_key;
  if v_payment.id is not null then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'reference', v_payment.reference,
      'amount_pesewas', v_payment.amount_pesewas, 'channel', v_payment.channel
    );
  end if;

  select * into v_hold from public.ticket_holds where id = v_order.hold_id;
  if v_hold.id is null or v_hold.status <> 'active' or v_hold.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'hold_expired');
  end if;

  v_reference := 'mt_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.payments (
    order_id, organizer_id, reference, idempotency_key, status, amount_pesewas,
    currency, channel, network, provider
  ) values (
    v_order.id, v_order.organizer_id, v_reference, p_idempotency_key, 'pending',
    v_order.buyer_total_pesewas, 'GHS', p_channel, p_network, 'paystack'
  );

  update public.orders set
    status = 'pending_payment',
    buyer_name = trim(p_buyer_name),
    buyer_phone = p_buyer_phone,
    buyer_email = lower(trim(p_buyer_email))
  where id = v_order.id;

  return jsonb_build_object(
    'ok', true, 'replay', false, 'reference', v_reference,
    'amount_pesewas', v_order.buyer_total_pesewas, 'currency', 'GHS', 'channel', p_channel
  );
end;
$$;

create or replace function private.mark_order_paid(
  p_reference text,
  p_amount int,
  p_currency text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_hold public.ticket_holds%rowtype;
  v_org uuid;
  v_held int;
  v_paid int;
  v_hold_active boolean;
  v_outcome text;
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if v_payment.id is null then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  v_org := v_order.organizer_id;
  perform 1 from public.organizers where id = v_org for update;
  perform 1 from public.events where id = v_order.event_id for update;

  if p_currency is distinct from 'GHS'
     or p_amount is distinct from v_payment.amount_pesewas
     or p_amount is distinct from v_order.buyer_total_pesewas then
    return jsonb_build_object('ok', false, 'result', 'amount_mismatch');
  end if;

  if v_payment.status = 'verified' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end if;

  if v_order.status = 'paid' then
    insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
    values (v_order.id, v_payment.id, v_order.buyer_total_pesewas, true, 'duplicate', 'recorded');
    update public.payments set
      status = 'refund_due',
      refund_pesewas = v_order.buyer_total_pesewas,
      refund_includes_fees = true
    where id = v_payment.id;
    return jsonb_build_object(
      'ok', true, 'result', 'duplicate_refund', 'order_id', v_order.id,
      'refund_pesewas', v_order.buyer_total_pesewas, 'includes_fees', true
    );
  end if;

  select * into v_item from public.order_items where order_id = v_order.id limit 1;
  select * into v_tier from public.ticket_tiers where id = v_item.tier_id for update;
  select * into v_hold from public.ticket_holds where id = v_order.hold_id for update;
  v_hold_active := v_hold.status = 'active' and v_hold.expires_at > now();

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = v_tier.id and h.status = 'active' and h.expires_at > now()
    and h.id is distinct from v_hold.id;

  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = v_tier.id and o.status = 'paid';

  if v_held + v_paid + v_item.quantity <= v_tier.quantity then
    v_outcome := case when v_hold_active then 'issued' else 'late_paid' end;
    update public.orders set status = 'paid', outcome = v_outcome where id = v_order.id;
    update public.payments set status = 'verified', verified_at = now() where id = v_payment.id;
    update public.ticket_holds set status = 'converted' where id = v_hold.id and status = 'active';
    if v_order.coupon_code is not null then
      update public.coupons set uses = uses + 1
      where event_id = v_order.event_id and upper(code) = upper(v_order.coupon_code);
    end if;
    return jsonb_build_object('ok', true, 'result', v_outcome, 'order_id', v_order.id);
  end if;

  insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
  values (v_order.id, v_payment.id, v_order.ticket_pesewas, false, 'late', 'recorded');
  update public.orders set status = 'refunded', outcome = 'late_refund' where id = v_order.id;
  update public.payments set
    status = 'refund_due',
    refund_pesewas = v_order.ticket_pesewas,
    refund_includes_fees = false,
    verified_at = now()
  where id = v_payment.id;
  return jsonb_build_object(
    'ok', true, 'result', 'late_refund', 'order_id', v_order.id,
    'refund_pesewas', v_order.ticket_pesewas, 'includes_fees', false
  );
end;
$$;

create or replace function private.free_claim(
  p_event_id uuid,
  p_tier_id uuid,
  p_quantity int,
  p_buyer_name text,
  p_buyer_phone text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_event public.events%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_held int;
  v_paid int;
  v_people int;
  v_phone_used int;
  v_free_used int;
  v_need int;
  v_pack_left int;
  v_pack_id uuid;
  v_take int;
  v_order_id uuid;
  v_existing uuid;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_buyer_name is null or length(trim(p_buyer_name)) < 1 or length(trim(p_buyer_name)) > 60
     or trim(p_buyer_name) !~ '[[:alnum:]]' then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if p_buyer_phone is null or p_buyer_phone !~ '^\+233[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;

  select id into v_existing from public.orders where idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return jsonb_build_object('ok', true, 'replay', true, 'order_id', v_existing);
  end if;

  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  perform 1 from public.organizers where id = v_org for update;
  select * into v_event from public.events where id = p_event_id for update;
  select * into v_tier from public.ticket_tiers
    where id = p_tier_id and event_id = p_event_id for update;
  if v_tier.id is null or v_event.status <> 'published' then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  if v_tier.price_pesewas <> 0 then
    return jsonb_build_object('ok', false, 'error', 'not_free');
  end if;
  if p_quantity < 1 or p_quantity > 10 or p_quantity * v_tier.admits_count > 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_people');
  end if;

  v_people := p_quantity * v_tier.admits_count;

  select coalesce(sum(oi.quantity * oi.admits_count), 0) into v_phone_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.buyer_phone = p_buyer_phone and o.status = 'paid';
  if v_phone_used + v_people > 10 then
    return jsonb_build_object('ok', false, 'error', 'phone_limit');
  end if;

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = p_tier_id and h.status = 'active' and h.expires_at > now();
  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = p_tier_id and o.status = 'paid';
  if v_tier.quantity - v_held - v_paid < p_quantity then
    return jsonb_build_object('ok', false, 'error', 'sold_out');
  end if;

  select coalesce(sum(oi.quantity * oi.admits_count), 0) into v_free_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.status = 'paid' and o.face_value_pesewas = 0;

  v_need := greatest(0, v_free_used + v_people - v_event.free_ticket_allowance);
  if v_need > 0 then
    select coalesce(sum(tickets_bought - tickets_used), 0) into v_pack_left
    from public.organizer_free_ticket_packs
    where event_id = p_event_id and status = 'paid';
    if v_pack_left < v_need then
      return jsonb_build_object('ok', false, 'error', 'allowance');
    end if;
    while v_need > 0 loop
      select id, least(tickets_bought - tickets_used, v_need)
        into v_pack_id, v_take
      from public.organizer_free_ticket_packs
      where event_id = p_event_id and status = 'paid' and tickets_bought > tickets_used
      order by created_at
      limit 1
      for update;
      exit when v_pack_id is null;
      update public.organizer_free_ticket_packs
      set tickets_used = tickets_used + v_take
      where id = v_pack_id;
      v_need := v_need - v_take;
    end loop;
  end if;

  insert into public.orders (
    organizer_id, event_id, status, buyer_name, buyer_phone, currency,
    ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas,
    face_value_pesewas, idempotency_key, outcome
  ) values (
    v_org, p_event_id, 'paid', trim(p_buyer_name), p_buyer_phone, 'GHS',
    0, 0, 0, 0, 0, p_idempotency_key, 'free'
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas
  ) values (
    v_order_id, p_tier_id, p_quantity, 0, v_tier.admits_count, 0, 0
  );

  return jsonb_build_object('ok', true, 'replay', false, 'order_id', v_order_id, 'name', trim(p_buyer_name));
end;
$$;

create or replace function private.list_pending_payment_refs()
returns table (reference text)
language sql
security definer
set search_path = public
as $$
  select p.reference
  from public.payments p
  where p.status = 'pending'
    and p.reference is not null
    and p.created_at > now() - interval '1 day'
  order by p.created_at
  limit 20;
$$;

create or replace function private.create_organizer(p_display_name text, p_whatsapp text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile uuid;
  v_org uuid;
  v_slug text;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_display_name is null or length(trim(p_display_name)) < 2 then
    raise exception 'name required' using errcode = '22023';
  end if;
  select id into v_org from public.organizers where owner_profile_id = v_profile limit 1;
  if v_org is not null then
    update public.organizers
    set display_name = trim(p_display_name),
        whatsapp_contact = nullif(trim(coalesce(p_whatsapp, '')), '')
    where id = v_org;
    return v_org;
  end if;
  v_slug := 'org-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  insert into public.organizers (owner_profile_id, slug, display_name, whatsapp_contact)
  values (v_profile, v_slug, trim(p_display_name), nullif(trim(coalesce(p_whatsapp, '')), ''))
  returning id into v_org;
  insert into public.organizer_members (organizer_id, profile_id, role)
  values (v_org, v_profile, 'owner');
  update public.profiles set role = 'organiser' where id = v_profile and role = 'buyer';
  return v_org;
end;
$$;

create or replace function private.publish_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_paid int;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null or v_event.organizer_id not in (select private.organizer_ids_for_profile()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select count(*) into v_paid from public.ticket_tiers
    where event_id = p_event_id and price_pesewas > 0;
  if v_paid > 0 and not exists (
    select 1 from public.organizers o where o.id = v_event.organizer_id and o.payout_ready
  ) then
    return jsonb_build_object('ok', false, 'error', 'needs_payout');
  end if;
  update public.events
  set status = 'published', published_at = coalesce(published_at, now())
  where id = p_event_id;
  return jsonb_build_object('ok', true, 'slug', v_event.slug);
end;
$$;

create or replace function private.save_test_recipient(
  p_organizer_id uuid,
  p_kind text,
  p_account_number text,
  p_bank_code text,
  p_account_name text,
  p_network text,
  p_recipient_code text,
  p_status text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_status not in ('pending', 'verified', 'needs_fix') then
    raise exception 'bad status' using errcode = '22023';
  end if;
  insert into public.payout_accounts (
    organizer_id, kind, account_number, bank_code, account_name, network,
    recipient_code, test_mode, status
  ) values (
    p_organizer_id, p_kind, p_account_number, p_bank_code, p_account_name, p_network,
    p_recipient_code, true, p_status
  ) returning id into v_id;
  update public.organizers
  set payout_ready = (p_status = 'verified')
  where id = p_organizer_id;
  return v_id;
end;
$$;

create or replace function private.event_sales(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_sold int;
  v_face int;
  v_gross int;
  v_today int;
begin
  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select
    coalesce(sum(oi.quantity * oi.admits_count), 0),
    coalesce(sum(o.face_value_pesewas), 0),
    coalesce(sum(o.buyer_total_pesewas), 0),
    coalesce(sum(o.face_value_pesewas) filter (where o.created_at::date = current_date), 0)
  into v_sold, v_face, v_gross, v_today
  from public.orders o
  left join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.status = 'paid';
  return jsonb_build_object(
    'tickets_sold', v_sold,
    'face_pesewas', v_face,
    'buyer_total_pesewas', v_gross,
    'today_face_pesewas', v_today
  );
end;
$$;

-- Public invoker wrappers. Grants, not SECURITY DEFINER, decide who can call.
create or replace function public.create_hold(p_event_id uuid, p_tier_id uuid, p_quantity int, p_idempotency_key text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.create_hold(p_event_id, p_tier_id, p_quantity, p_idempotency_key);
$$;

create or replace function public.expire_checkout_holds()
returns int language sql security invoker set search_path = '' as $$
  select private.expire_checkout_holds();
$$;

create or replace function public.extend_hold(p_hold_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.extend_hold(p_hold_id);
$$;

create or replace function public.apply_coupon(p_order_id uuid, p_code text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.apply_coupon(p_order_id, p_code);
$$;

create or replace function public.create_payment_attempt(
  p_order_id uuid, p_idempotency_key text, p_channel text, p_network text,
  p_buyer_name text, p_buyer_phone text, p_buyer_email text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.create_payment_attempt(p_order_id, p_idempotency_key, p_channel, p_network, p_buyer_name, p_buyer_phone, p_buyer_email);
$$;

create or replace function public.mark_order_paid(p_reference text, p_amount int, p_currency text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.mark_order_paid(p_reference, p_amount, p_currency);
$$;

create or replace function public.free_claim(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_buyer_name text, p_buyer_phone text, p_idempotency_key text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.free_claim(p_event_id, p_tier_id, p_quantity, p_buyer_name, p_buyer_phone, p_idempotency_key);
$$;

create or replace function public.list_pending_payment_refs()
returns table (reference text) language sql security invoker set search_path = '' as $$
  select * from private.list_pending_payment_refs();
$$;

create or replace function public.create_organizer(p_display_name text, p_whatsapp text)
returns uuid language sql security invoker set search_path = '' as $$
  select private.create_organizer(p_display_name, p_whatsapp);
$$;

create or replace function public.publish_event(p_event_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.publish_event(p_event_id);
$$;

create or replace function public.save_test_recipient(
  p_organizer_id uuid, p_kind text, p_account_number text, p_bank_code text,
  p_account_name text, p_network text, p_recipient_code text, p_status text
) returns uuid language sql security invoker set search_path = '' as $$
  select private.save_test_recipient(p_organizer_id, p_kind, p_account_number, p_bank_code, p_account_name, p_network, p_recipient_code, p_status);
$$;

create or replace function public.event_sales(p_event_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.event_sales(p_event_id);
$$;

revoke all on function private.create_hold(uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function private.expire_checkout_holds() from public, anon, authenticated;
revoke all on function private.extend_hold(uuid) from public, anon, authenticated;
revoke all on function private.apply_coupon(uuid, text) from public, anon, authenticated;
revoke all on function private.create_payment_attempt(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.mark_order_paid(text, int, text) from public, anon, authenticated;
revoke all on function private.free_claim(uuid, uuid, int, text, text, text) from public, anon, authenticated;
revoke all on function private.list_pending_payment_refs() from public, anon, authenticated;
revoke all on function private.save_test_recipient(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.create_organizer(text, text) from public, anon;
revoke all on function private.publish_event(uuid) from public, anon;
revoke all on function private.event_sales(uuid) from public, anon;

grant execute on function private.create_hold(uuid, uuid, int, text) to service_role;
grant execute on function private.expire_checkout_holds() to service_role;
grant execute on function private.extend_hold(uuid) to service_role;
grant execute on function private.apply_coupon(uuid, text) to service_role;
grant execute on function private.create_payment_attempt(uuid, text, text, text, text, text, text) to service_role;
grant execute on function private.mark_order_paid(text, int, text) to service_role;
grant execute on function private.free_claim(uuid, uuid, int, text, text, text) to service_role;
grant execute on function private.list_pending_payment_refs() to service_role;
grant execute on function private.save_test_recipient(uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function private.create_organizer(text, text) to authenticated, service_role;
grant execute on function private.publish_event(uuid) to authenticated, service_role;
grant execute on function private.event_sales(uuid) to authenticated, service_role;

revoke all on function public.create_hold(uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function public.expire_checkout_holds() from public, anon, authenticated;
revoke all on function public.extend_hold(uuid) from public, anon, authenticated;
revoke all on function public.apply_coupon(uuid, text) from public, anon, authenticated;
revoke all on function public.create_payment_attempt(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.mark_order_paid(text, int, text) from public, anon, authenticated;
revoke all on function public.free_claim(uuid, uuid, int, text, text, text) from public, anon, authenticated;
revoke all on function public.list_pending_payment_refs() from public, anon, authenticated;
revoke all on function public.save_test_recipient(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.create_organizer(text, text) from public, anon;
revoke all on function public.publish_event(uuid) from public, anon;
revoke all on function public.event_sales(uuid) from public, anon;

grant execute on function public.create_hold(uuid, uuid, int, text) to service_role;
grant execute on function public.expire_checkout_holds() to service_role;
grant execute on function public.extend_hold(uuid) to service_role;
grant execute on function public.apply_coupon(uuid, text) to service_role;
grant execute on function public.create_payment_attempt(uuid, text, text, text, text, text, text) to service_role;
grant execute on function public.mark_order_paid(text, int, text) to service_role;
grant execute on function public.free_claim(uuid, uuid, int, text, text, text) to service_role;
grant execute on function public.list_pending_payment_refs() to service_role;
grant execute on function public.save_test_recipient(uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function public.create_organizer(text, text) to authenticated;
grant execute on function public.publish_event(uuid) to authenticated;
grant execute on function public.event_sales(uuid) to authenticated;
