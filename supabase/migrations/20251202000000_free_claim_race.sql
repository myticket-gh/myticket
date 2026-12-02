-- Two free claims can pass the idempotency select before either insert.
-- The loser of orders_idempotency_key returns the existing order when the phone matches, and refuses otherwise.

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
set search_path = ''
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
  v_existing_phone text;
  v_constraint text;
begin
  if p_idempotency_key is null or length(pg_catalog.btrim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_buyer_name is null or length(pg_catalog.btrim(p_buyer_name)) < 1 or length(pg_catalog.btrim(p_buyer_name)) > 60
     or pg_catalog.btrim(p_buyer_name) !~ '[[:alnum:]]' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if p_buyer_phone is null or p_buyer_phone !~ '^\+233[0-9]{9}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;

  select id, buyer_phone into v_existing, v_existing_phone
    from public.orders where idempotency_key = p_idempotency_key;
  if v_existing is not null then
    if v_existing_phone is distinct from p_buyer_phone then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'idempotency_conflict');
    end if;
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'order_id', v_existing);
  end if;

  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  perform 1 from public.organizers where id = v_org for update;
  select * into v_event from public.events where id = p_event_id for update;
  select * into v_tier from public.ticket_tiers
    where id = p_tier_id and event_id = p_event_id for update;
  if v_tier.id is null or v_event.status <> 'published' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  if v_tier.price_pesewas <> 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_free');
  end if;
  if p_quantity < 1 or p_quantity > 10 or p_quantity * v_tier.admits_count > 10 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_people');
  end if;

  v_people := p_quantity * v_tier.admits_count;

  select coalesce(sum(oi.quantity * oi.admits_count), 0) into v_phone_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.buyer_phone = p_buyer_phone and o.status = 'paid';
  if v_phone_used + v_people > 10 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'phone_limit');
  end if;

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = p_tier_id and h.status = 'active' and h.expires_at > pg_catalog.now();
  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = p_tier_id and o.status = 'paid';
  if v_tier.quantity - v_held - v_paid < p_quantity then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sold_out');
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
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'allowance');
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
    v_org, p_event_id, 'paid', pg_catalog.btrim(p_buyer_name), p_buyer_phone, 'GHS',
    0, 0, 0, 0, 0, p_idempotency_key, 'free'
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas
  ) values (
    v_order_id, p_tier_id, p_quantity, 0, v_tier.admits_count, 0, 0
  );

  return pg_catalog.jsonb_build_object('ok', true, 'replay', false, 'order_id', v_order_id, 'name', pg_catalog.btrim(p_buyer_name));
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint is distinct from 'orders_idempotency_key' then
      raise;
    end if;
    select id, buyer_phone into v_existing, v_existing_phone
      from public.orders where idempotency_key = p_idempotency_key;
    if v_existing is null or v_existing_phone is distinct from p_buyer_phone then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'idempotency_conflict');
    end if;
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'order_id', v_existing);
end;
$$;
