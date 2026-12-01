-- Review fixes. Forward only. Money functions keep an empty search_path.
-- Publish goes through publish_event. Coupon limits count live reservations.

alter function private.quote_order_fees(jsonb) set search_path = '';
alter function private.create_hold(uuid, uuid, int, text) set search_path = '';
alter function private.expire_checkout_holds() set search_path = '';
alter function private.create_payment_attempt(uuid, text, text, text, text, text, text) set search_path = '';
alter function private.mark_order_paid(text, int, text) set search_path = '';
alter function private.free_claim(uuid, uuid, int, text, text, text) set search_path = '';
alter function private.list_pending_payment_refs() set search_path = '';
alter function private.create_organizer(text, text) set search_path = '';
alter function private.save_test_recipient(uuid, text, text, text, text, text, text, text) set search_path = '';
alter function private.event_sales(uuid) set search_path = '';
alter function private.public_event(text, text) set search_path = '';

create or replace function private.event_on_sale(p_event public.events)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_event.status = 'published'
    and (p_event.ends_at is null or p_event.ends_at > pg_catalog.now());
$$;

create or replace function private.refuse_closed_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = new.event_id;
  if v_event.id is null or not private.event_on_sale(v_event) then
    raise exception 'not_on_sale' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_holds_open_sale on public.ticket_holds;
create trigger ticket_holds_open_sale
  before insert on public.ticket_holds
  for each row execute function private.refuse_closed_sale();

drop trigger if exists orders_open_sale on public.orders;
create trigger orders_open_sale
  before insert on public.orders
  for each row
  when (new.status in ('held', 'paid'))
  execute function private.refuse_closed_sale();

create or replace function public.create_hold(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.event_on_sale(v_event) then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  begin
    return private.create_hold(p_event_id, p_tier_id, p_quantity, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

create or replace function public.free_claim(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_buyer_name text, p_buyer_phone text, p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.event_on_sale(v_event) then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  begin
    return private.free_claim(p_event_id, p_tier_id, p_quantity, p_buyer_name, p_buyer_phone, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

create or replace function private.extend_hold(p_hold_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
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
  if v_hold.expires_at > pg_catalog.now() + interval '2 minutes' then
    return jsonb_build_object('ok', false, 'error', 'not_yet', 'expires_at', v_hold.expires_at);
  end if;
  update public.ticket_holds
  set expires_at = pg_catalog.now() + interval '5 minutes', extended_count = 1
  where id = p_hold_id
  returning expires_at into v_hold.expires_at;
  return jsonb_build_object('ok', true, 'expires_at', v_hold.expires_at);
end;
$$;

create or replace function private.apply_coupon(p_order_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_coupon public.coupons%rowtype;
  v_quote jsonb;
  v_bps int := 0;
  v_fixed int := 0;
  v_reserved int := 0;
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
  if v_coupon.expires_at is not null and v_coupon.expires_at <= pg_catalog.now() then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  select count(*) into v_reserved
  from public.orders o
  where o.event_id = v_order.event_id
    and upper(o.coupon_code) = upper(trim(p_code))
    and o.id <> p_order_id
    and (
      o.status = 'paid'
      or (
        o.status in ('held', 'pending_payment')
        and exists (
          select 1 from public.ticket_holds h
          where h.id = o.hold_id and h.status = 'active' and h.expires_at > pg_catalog.now()
        )
      )
    );
  if v_coupon.max_uses is not null and (v_coupon.uses >= v_coupon.max_uses or v_reserved >= v_coupon.max_uses) then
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

create or replace function private.guard_coupon_on_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coupon public.coupons%rowtype;
  v_paid int;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.coupon_code is not null then
    select * into v_coupon from public.coupons
      where event_id = new.event_id and upper(code) = upper(new.coupon_code)
      for update;
    if v_coupon.id is not null and v_coupon.max_uses is not null then
      select count(*) into v_paid
      from public.orders o
      where o.event_id = new.event_id
        and upper(o.coupon_code) = upper(new.coupon_code)
        and o.status = 'paid'
        and o.id <> new.id;
      if v_paid >= v_coupon.max_uses then
        raise exception 'used_up' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_coupon_on_pay on public.orders;
create trigger orders_coupon_on_pay
  before update of status on public.orders
  for each row execute function private.guard_coupon_on_pay();

create or replace function private.coupon_uses_match_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select count(*) into new.uses
  from public.orders o
  where o.event_id = new.event_id
    and upper(o.coupon_code) = upper(new.code)
    and o.status = 'paid';
  return new;
end;
$$;

drop trigger if exists coupons_uses_match_paid on public.coupons;
create trigger coupons_uses_match_paid
  before update of uses on public.coupons
  for each row execute function private.coupon_uses_match_paid();

create or replace function public.mark_order_paid(p_reference text, p_amount int, p_currency text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
  v_payment_id uuid;
  v_order_id uuid;
  v_amount int;
begin
  v_result := private.mark_order_paid(p_reference, p_amount, p_currency);
  if v_result->>'result' = 'amount_mismatch' then
    select id, order_id into v_payment_id, v_order_id
    from public.payments where reference = p_reference;
    if v_payment_id is not null and not exists (
      select 1 from public.refunds r
      where r.payment_id = v_payment_id and r.reason = 'amount_mismatch'
    ) then
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order_id, v_payment_id, p_amount, true, 'amount_mismatch', 'recorded');
      v_result := v_result || jsonb_build_object('refund_pesewas', p_amount, 'includes_fees', true);
    end if;
  end if;
  return v_result;
exception
  when sqlstate 'P0001' then
    select id, order_id, amount_pesewas into v_payment_id, v_order_id, v_amount
    from public.payments where reference = p_reference;
    if v_payment_id is null then
      return jsonb_build_object('ok', false, 'result', 'not_found');
    end if;
    update public.orders
    set status = 'refunded', outcome = 'coupon_exhausted'
    where id = v_order_id and status is distinct from 'paid';
    update public.payments
    set status = 'refund_due', refund_pesewas = v_amount, refund_includes_fees = true
    where id = v_payment_id;
    insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
    values (v_order_id, v_payment_id, v_amount, true, 'coupon_exhausted', 'recorded');
    return jsonb_build_object(
      'ok', true, 'result', 'coupon_exhausted', 'refund_pesewas', v_amount, 'includes_fees', true
    );
end;
$$;

create or replace function private.guard_event_publish()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_publishing boolean;
begin
  v_publishing := (tg_op = 'INSERT' and new.status = 'published')
    or (tg_op = 'UPDATE' and new.status = 'published' and old.status is distinct from 'published');
  if not v_publishing then
    return new;
  end if;
  if current_setting('myticket.allow_publish', true) = 'on' then
    return new;
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = current_user and rolsuper) then
    return new;
  end if;
  raise exception 'publish only through publish_event' using errcode = '42501';
end;
$$;

drop trigger if exists events_publish_guard on public.events;
create trigger events_publish_guard
  before insert or update of status on public.events
  for each row execute function private.guard_event_publish();

revoke update on table public.events from authenticated, anon;
grant update (
  title, slug, capacity, starts_at, ends_at, fixed_qr, venue_name, description,
  poster_url, visibility, private_key, free_ticket_allowance, whatsapp_sales
) on public.events to authenticated;

create or replace function private.publish_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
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
  perform set_config('myticket.allow_publish', 'on', true);
  update public.events
  set status = 'published', published_at = coalesce(published_at, pg_catalog.now())
  where id = p_event_id;
  return jsonb_build_object('ok', true, 'slug', v_event.slug);
end;
$$;

create or replace function private.buy_free_pack(p_event_id uuid, p_pack_size int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price int;
  v_org uuid;
  v_id uuid;
begin
  v_price := case p_pack_size
    when 50 then 2550
    when 100 then 5099
    when 150 then 7649
    when 250 then 12749
    else null
  end;
  if v_price is null then
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;
  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.organizer_free_ticket_packs (
    event_id, pack_size, tickets_bought, tickets_used, price_pesewas, buyer_total_pesewas, status
  ) values (
    p_event_id, p_pack_size, p_pack_size, 0, v_price, v_price, 'recorded'
  ) returning id into v_id;
  return jsonb_build_object('ok', true, 'pack_id', v_id, 'buyer_total_pesewas', v_price);
end;
$$;

revoke all on function private.buy_free_pack(uuid, int) from public, anon, authenticated;
grant execute on function private.buy_free_pack(uuid, int) to authenticated, service_role;

create or replace function public.buy_free_pack(p_event_id uuid, p_pack_size int)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.buy_free_pack(p_event_id, p_pack_size);
$$;

revoke all on function public.buy_free_pack(uuid, int) from public, anon;
grant execute on function public.buy_free_pack(uuid, int) to authenticated, service_role;
