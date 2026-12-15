-- A coupon that makes the ticket GH¢ 0 uses the event's free 100 (D-115).
-- The held order's face value becomes 0, so the next redemption counts it.
-- Written only. Not applied to a hosted database.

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
  v_people int := 0;
  v_free_used int := 0;
  v_allow int := 100;
  v_pack_left int := 0;
  v_need int := 0;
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

  if coalesce((v_quote->>'ticket_pesewas')::int, 0) = 0 then
    perform 1 from public.events where id = v_order.event_id for update;
    select e.free_ticket_allowance into v_allow
    from public.events e
    where e.id = v_order.event_id;
    v_people := v_item.quantity * coalesce(v_item.admits_count, 1);
    select coalesce(sum(oi.quantity * coalesce(oi.admits_count, 1)), 0)::int into v_free_used
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    where o.event_id = v_order.event_id
      and o.id <> p_order_id
      and o.face_value_pesewas = 0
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
    v_need := greatest(0, v_free_used + v_people - coalesce(v_allow, 100));
    if v_need > 0 then
      select coalesce(sum(tickets_bought - tickets_used), 0)::int into v_pack_left
      from public.organizer_free_ticket_packs
      where event_id = v_order.event_id and status = 'paid';
      if v_pack_left < v_need then
        return jsonb_build_object('ok', false, 'error', 'allowance');
      end if;
    end if;
  end if;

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
