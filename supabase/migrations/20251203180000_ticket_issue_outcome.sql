-- In-hold payment is paid until the ticket rows exist.
-- Hosted Workers cannot finish issue inside mark_order_paid, so outcome
-- stays paid until note_tickets_issued sees quantity * admits_count rows.
-- late_paid and the refund results are unchanged. No backfill.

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
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if v_payment.id is null then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  v_org := v_order.organizer_id;
  perform 1 from public.organizers where id = v_org for update;
  perform 1 from public.events where id = v_order.event_id for update;

  if exists (
    select 1 from public.refunds r
    where r.payment_id = v_payment.id
      and r.reason in ('late', 'coupon_exhausted', 'duplicate')
  ) then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end if;

  if p_currency is distinct from 'GHS'
     or p_amount is distinct from v_payment.amount_pesewas
     or p_amount is distinct from v_order.buyer_total_pesewas then
    return jsonb_build_object('ok', false, 'result', 'amount_mismatch');
  end if;

  select status into v_event_status from public.events where id = v_order.event_id;
  if v_event_status = 'cancelled' then
    begin
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_order.id, v_payment.id, coalesce(v_order.ticket_pesewas, 0), false, 'late', 'recorded');
    exception
      when unique_violation then
        return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
    end;
    update public.orders set status = 'refunded', outcome = 'late_refund' where id = v_order.id;
    update public.payments set
      status = 'refund_due',
      refund_pesewas = coalesce(v_order.ticket_pesewas, 0),
      refund_includes_fees = false,
      verified_at = pg_catalog.now()
    where id = v_payment.id;
    return jsonb_build_object(
      'ok', true, 'result', 'late_refund', 'order_id', v_order.id,
      'refund_pesewas', coalesce(v_order.ticket_pesewas, 0), 'includes_fees', false
    );
  end if;

  if v_payment.status = 'verified' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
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

  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = v_tier.id and o.status = 'paid';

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



create or replace function private.note_tickets_issued(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_need int;
  v_count int;
  v_id text;
begin
  if p_reference is null or length(p_reference) < 8 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if p_reference like 'free_%' then
    v_id := substring(p_reference from 6);
    if v_id !~ '^[0-9a-fA-F-]{36}$' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select * into v_order from public.orders where id = v_id::uuid for update;
  elsif p_reference ~ '^[0-9a-fA-F-]{36}$' then
    select * into v_order from public.orders where id = p_reference::uuid for update;
  else
    select o.* into v_order
      from public.payments as payment
      join public.orders as o on o.id = payment.order_id
     where payment.reference = p_reference
     limit 1
     for update of o;
  end if;

  if v_order.id is null or v_order.status is distinct from 'paid' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_paid');
  end if;

  select coalesce(sum(item.quantity * item.admits_count), 0)::int
    into v_need
    from public.order_items as item
   where item.order_id = v_order.id;

  select count(*)::int into v_count
    from public.tickets
   where order_id = v_order.id;

  if v_need < 1 or v_count is distinct from v_need then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'count', 'tickets', v_count);
  end if;

  if v_order.outcome is distinct from 'paid' and v_order.outcome is distinct from 'issued' then
    return pg_catalog.jsonb_build_object('ok', true, 'outcome', v_order.outcome);
  end if;

  update public.orders
     set outcome = 'issued'
   where id = v_order.id
     and status = 'paid'
     and outcome in ('paid', 'issued');
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_paid');
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'outcome', 'issued');
end;
$$;

create or replace function public.note_tickets_issued(p_reference text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.note_tickets_issued(p_reference);
$$;

revoke all on function private.note_tickets_issued(text) from public, anon, authenticated;
revoke all on function public.note_tickets_issued(text) from public, anon, authenticated;
grant execute on function private.note_tickets_issued(text) to service_role;
grant execute on function public.note_tickets_issued(text) to service_role;
