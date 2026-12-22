-- Checkout money hardening.
-- P0-5: coupons may change buyer_total only while the order is still held.
-- P0-4: amount_mismatch records a refund and returns refund_pesewas.
-- P1-1: a payment that lands on a cancelled event refunds the full buyer total.
-- P1-2: live seats on partly_refunded orders still occupy tier capacity.
-- P0-2: list paid orders that still have no issued tickets after a short grace window.
-- Additive and idempotent. Matches live staging signatures.

create or replace function private.create_hold(
  p_event_id uuid,
  p_tier_id uuid,
  p_quantity int,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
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
  v_graduated boolean;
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

  select coalesce(sum(seat.qty), 0) into v_paid
  from (
    select
      case
        when o.status = 'paid' then oi.quantity
        when o.status = 'partly_refunded' then
          case
            when exists (
              select 1 from public.tickets t where t.order_id = o.id
            ) then (
              select ceil(count(*)::numeric / greatest(coalesce(oi.admits_count, 1), 1))::int
              from public.tickets t
              where t.order_id = o.id
                and t.voided_at is null
            )
            else oi.quantity
          end
        else 0
      end as qty
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.tier_id = p_tier_id
      and o.status in ('paid', 'partly_refunded')
  ) seat;

  if v_tier.quantity - v_held - v_paid < p_quantity then
    return jsonb_build_object('ok', false, 'error', 'sold_out', 'available', greatest(v_tier.quantity - v_held - v_paid, 0));
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_tier.price_pesewas,
    'quantity', p_quantity,
    'admits_count', v_tier.admits_count
  )));
  v_face := (v_quote->>'ticket_pesewas')::int;

  v_graduated := private.organiser_graduated(v_org);
  if v_graduated then
    v_cap := coalesce(v_event.sales_cap_pesewas, 1000000);
    v_committed := private.sales_committed(v_org, p_event_id);
  else
    select coalesce(o.sales_cap_pesewas, 300000) into v_cap
    from public.organizers o where o.id = v_org;
    v_committed := private.sales_committed(v_org, null);
  end if;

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
$fn$;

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
  if v_order.id is null or v_order.status is distinct from 'held' then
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

create or replace function private.mark_order_paid(
  p_reference text,
  p_amount int,
  p_currency text
) returns jsonb
language plpgsql
security definer
set search_path = ''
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
  v_event_status public.event_status;
  v_refund int;
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if v_payment.id is null then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  v_org := v_order.organizer_id;
  perform 1 from public.organizers where id = v_org for update;
  perform 1 from public.events where id = v_order.event_id for update;

  if v_payment.status = 'verified'
     or exists (
       select 1 from public.refunds r
       where r.payment_id = v_payment.id
         and r.reason in ('late', 'coupon_exhausted', 'duplicate', 'amount_mismatch')
     ) then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end if;

  if v_payment.status is distinct from 'pending' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end if;

  if p_currency is distinct from 'GHS'
     or p_amount is distinct from v_payment.amount_pesewas
     or p_amount is distinct from v_order.buyer_total_pesewas then
    v_refund := coalesce(p_amount, v_payment.amount_pesewas, 0);
    begin
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order.id, v_payment.id, v_refund, true, 'amount_mismatch', 'recorded');
    exception
      when unique_violation then
        return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
    end;
    update public.payments set
      status = 'refund_due',
      refund_pesewas = v_refund,
      refund_includes_fees = true,
      verified_at = pg_catalog.now()
    where id = v_payment.id;
    return jsonb_build_object(
      'ok', false, 'result', 'amount_mismatch', 'order_id', v_order.id,
      'refund_pesewas', v_refund, 'includes_fees', true
    );
  end if;

  select status into v_event_status from public.events where id = v_order.event_id;
  if v_event_status = 'cancelled' then
    v_refund := coalesce(v_order.buyer_total_pesewas, 0);
    begin
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order.id, v_payment.id, v_refund, true, 'late', 'recorded');
    exception
      when unique_violation then
        return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
    end;
    update public.orders set status = 'refunded', outcome = 'late_refund' where id = v_order.id;
    update public.payments set
      status = 'refund_due',
      refund_pesewas = v_refund,
      refund_includes_fees = true,
      verified_at = pg_catalog.now()
    where id = v_payment.id;
    return jsonb_build_object(
      'ok', true, 'result', 'late_refund', 'order_id', v_order.id,
      'refund_pesewas', v_refund, 'includes_fees', true
    );
  end if;

  if v_order.status = 'paid' then
    begin
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order.id, v_payment.id, v_order.buyer_total_pesewas, true, 'duplicate', 'recorded');
    exception
      when unique_violation then
        return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
    end;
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

  select coalesce(sum(seat.qty), 0) into v_paid
  from (
    select
      case
        when o.status = 'paid' then oi.quantity
        when o.status = 'partly_refunded' then
          case
            when exists (
              select 1 from public.tickets t where t.order_id = o.id
            ) then (
              select ceil(count(*)::numeric / greatest(coalesce(oi.admits_count, 1), 1))::int
              from public.tickets t
              where t.order_id = o.id
                and t.voided_at is null
            )
            else oi.quantity
          end
        else 0
      end as qty
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.tier_id = v_tier.id
      and o.status in ('paid', 'partly_refunded')
  ) seat;

  if v_held + v_paid + v_item.quantity <= v_tier.quantity then
    v_outcome := case when v_hold_active then 'paid' else 'late_paid' end;
    update public.orders set status = 'paid', outcome = v_outcome where id = v_order.id;
    update public.payments set status = 'verified', verified_at = now() where id = v_payment.id;
    update public.ticket_holds set status = 'converted' where id = v_hold.id and status = 'active';
    if v_order.coupon_code is not null then
      update public.coupons set uses = uses + 1
      where event_id = v_order.event_id and upper(code) = upper(v_order.coupon_code);
    end if;
    perform private.ledger_post_payment_verified(v_payment.id);
    return jsonb_build_object('ok', true, 'result', v_outcome, 'order_id', v_order.id);
  end if;

  begin
    insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
    values (v_order.id, v_payment.id, v_order.ticket_pesewas, false, 'late', 'recorded');
  exception
    when unique_violation then
      return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end;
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
  return v_result;
exception
  when sqlstate 'P0001' then
    select id, order_id, amount_pesewas into v_payment_id, v_order_id, v_amount
    from public.payments where reference = p_reference;
    if v_payment_id is null then
      return jsonb_build_object('ok', false, 'result', 'not_found');
    end if;
    if exists (
      select 1 from public.refunds r
      where r.payment_id = v_payment_id and r.reason = 'coupon_exhausted'
    ) then
      return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order_id);
    end if;
    update public.orders
    set status = 'refunded', outcome = 'coupon_exhausted'
    where id = v_order_id and status is distinct from 'paid';
    update public.payments
    set status = 'refund_due', refund_pesewas = v_amount, refund_includes_fees = true
    where id = v_payment_id;
    begin
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order_id, v_payment_id, v_amount, true, 'coupon_exhausted', 'recorded');
    exception
      when unique_violation then
        return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order_id);
    end;
    return jsonb_build_object(
      'ok', true, 'result', 'coupon_exhausted', 'refund_pesewas', v_amount, 'includes_fees', true
    );
end;
$$;

-- A cancelled-event refund now returns the full buyer total with fees.
-- Book that like a duplicate/mismatch refund so the journal still balances.
create or replace function private.ledger_post_refund_by_id(p_refund_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refunds%rowtype;
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_clearing uuid;
  v_held uuid;
  v_refunds uuid;
  v_reserve uuid;
  v_platform uuid;
  v_paystack uuid;
  v_lines jsonb;
  v_reserve_amt int;
  v_platform_booking int;
  v_org uuid;
  v_event uuid;
begin
  select * into v_refund from public.refunds where id = p_refund_id;
  if v_refund.id is null or v_refund.status not in ('recorded', 'sent', 'succeeded', 'failed', 'needs_attention') then
    return;
  end if;

  select * into v_payment from public.payments where id = v_refund.payment_id;
  if v_payment.id is null then
    raise exception 'refund % has no payment', p_refund_id using errcode = '23503';
  end if;

  v_clearing := private.ensure_ledger_account('buyer_payment_clearing');
  v_refunds := private.ensure_ledger_account('refunds_payable');

  if v_refund.order_id is not null then
    select * into v_order from public.orders where id = v_refund.order_id;
  elsif v_payment.order_id is not null then
    select * into v_order from public.orders where id = v_payment.order_id;
  end if;

  v_org := coalesce(v_order.organizer_id, v_payment.organizer_id);
  v_event := v_order.event_id;

  if v_refund.reason in ('duplicate', 'coupon_exhausted', 'amount_mismatch')
     or (v_refund.reason = 'paystack_refund' and v_refund.includes_fees)
     or (v_refund.reason = 'late' and v_refund.includes_fees) then
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_refund.amount_pesewas, 'credit_pesewas', 0),
      jsonb_build_object('account_id', v_refunds, 'debit_pesewas', 0, 'credit_pesewas', v_refund.amount_pesewas)
    );
    perform private.post_ledger_journal(
      'refund:' || v_refund.id::text,
      'refund_recorded',
      v_org,
      v_event,
      v_payment.id,
      v_refund.id,
      v_lines
    );
    return;
  end if;

  if v_refund.reason = 'late' and v_order.id is not null then
    v_reserve := private.ensure_ledger_account('refund_reserve');
    v_platform := private.ensure_ledger_account('platform_fee_revenue');
    v_paystack := private.ensure_ledger_account('paystack_fee_liability');
    v_reserve_amt := least((v_order.ticket_pesewas + 99) / 100, v_order.booking_fee_pesewas);
    v_platform_booking := v_order.booking_fee_pesewas - v_reserve_amt;
    -- A zero line breaks ledger_entries_one_side. Omit it; the totals still match.
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_payment.amount_pesewas, 'credit_pesewas', 0),
      jsonb_build_object('account_id', v_refunds, 'debit_pesewas', 0, 'credit_pesewas', v_refund.amount_pesewas)
    );
    if coalesce(v_reserve_amt, 0) > 0 then
      v_lines := v_lines || jsonb_build_array(
        jsonb_build_object('account_id', v_reserve, 'debit_pesewas', 0, 'credit_pesewas', v_reserve_amt)
      );
    end if;
    if coalesce(v_platform_booking, 0) > 0 then
      v_lines := v_lines || jsonb_build_array(
        jsonb_build_object('account_id', v_platform, 'debit_pesewas', 0, 'credit_pesewas', v_platform_booking)
      );
    end if;
    if coalesce(v_order.payment_fee_pesewas, 0) > 0 then
      v_lines := v_lines || jsonb_build_array(
        jsonb_build_object('account_id', v_paystack, 'debit_pesewas', 0, 'credit_pesewas', v_order.payment_fee_pesewas)
      );
    end if;
    perform private.post_ledger_journal(
      'refund:' || v_refund.id::text,
      'refund_late',
      v_order.organizer_id,
      v_order.event_id,
      v_payment.id,
      v_refund.id,
      v_lines
    );
    return;
  end if;

  if v_refund.order_id is not null and v_order.status in ('paid', 'refunded', 'partly_refunded') and v_refund.includes_fees = false then
    v_held := private.ensure_ledger_account('organizer_held', v_order.organizer_id, v_order.event_id);
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_held, 'debit_pesewas', v_refund.amount_pesewas, 'credit_pesewas', 0),
      jsonb_build_object('account_id', v_refunds, 'debit_pesewas', 0, 'credit_pesewas', v_refund.amount_pesewas)
    );
    perform private.post_ledger_journal(
      'refund:' || v_refund.id::text,
      'refund_from_held',
      v_order.organizer_id,
      v_order.event_id,
      v_payment.id,
      v_refund.id,
      v_lines
    );
    return;
  end if;

  raise exception 'unbooked refund % (reason %)', p_refund_id, v_refund.reason using errcode = '22023';
end;
$$;

revoke all on function private.ledger_post_refund_by_id(uuid) from public, anon, authenticated;

create or replace function private.list_unissued_paid_refs(p_limit int default 50)
returns table (reference text)
language sql
security definer
set search_path = ''
as $$
  select listed.reference
  from (
    select
      coalesce(p.reference, 'free_' || o.id::text) as reference,
      coalesce(p.verified_at, o.created_at) as ready_at
    from public.orders o
    left join public.payments p
      on p.order_id = o.id
     and p.status = 'verified'
    where o.status = 'paid'
      and coalesce(p.verified_at, o.created_at) <= pg_catalog.now() - interval '30 seconds'
      and (
        o.outcome is distinct from 'issued'
        or (
          select count(*)::int from public.tickets t where t.order_id = o.id
        ) < (
          select coalesce(sum(oi.quantity * coalesce(oi.admits_count, 1)), 0)::int
          from public.order_items oi
          where oi.order_id = o.id
        )
      )
  ) listed
  where listed.reference is not null
  order by listed.ready_at
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

create or replace function public.list_unissued_paid_refs(p_limit int default 50)
returns table (reference text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.list_unissued_paid_refs(p_limit);
$$;

revoke all on function private.create_hold(uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function public.create_hold(uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function private.create_hold(uuid, uuid, int, text) to service_role;
grant execute on function public.create_hold(uuid, uuid, int, text) to service_role;

revoke all on function private.apply_coupon(uuid, text) from public, anon, authenticated;
revoke all on function public.apply_coupon(uuid, text) from public, anon, authenticated;
grant execute on function private.apply_coupon(uuid, text) to service_role;
grant execute on function public.apply_coupon(uuid, text) to service_role;

revoke all on function private.mark_order_paid(text, int, text) from public, anon, authenticated;
revoke all on function public.mark_order_paid(text, int, text) from public, anon, authenticated;
grant execute on function private.mark_order_paid(text, int, text) to service_role;
grant execute on function public.mark_order_paid(text, int, text) to service_role;

revoke all on function private.list_unissued_paid_refs(int) from public, anon, authenticated;
revoke all on function public.list_unissued_paid_refs(int) from public, anon, authenticated;
grant execute on function private.list_unissued_paid_refs(int) to service_role;
grant execute on function public.list_unissued_paid_refs(int) to service_role;
