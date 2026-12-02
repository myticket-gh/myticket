-- An amount-mismatch row is not a settled refund. Only late, coupon_exhausted,
-- and duplicate refunds make a later mark_order_paid a duplicate_noop.

create unique index if not exists refunds_one_reason_per_payment
  on public.refunds (payment_id, reason)
  where payment_id is not null
    and reason in ('duplicate', 'late', 'coupon_exhausted', 'amount_mismatch');

create or replace function private.ensure_ledger_account(
  p_kind public.ledger_account_kind,
  p_organizer_id uuid default null,
  p_event_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_kind = 'organizer_held' then
    if p_organizer_id is null or p_event_id is null then
      raise exception 'organizer_held needs organizer and event' using errcode = '22023';
    end if;
    select id into v_id from public.ledger_accounts
    where kind = p_kind and organizer_id = p_organizer_id and event_id = p_event_id;
    if v_id is null then
      begin
        insert into public.ledger_accounts (kind, organizer_id, event_id)
        values (p_kind, p_organizer_id, p_event_id)
        returning id into v_id;
      exception
        when unique_violation then
          select id into v_id from public.ledger_accounts
          where kind = p_kind and organizer_id = p_organizer_id and event_id = p_event_id;
          if v_id is null then
            raise;
          end if;
      end;
    end if;
    return v_id;
  end if;

  select id into v_id from public.ledger_accounts
  where kind = p_kind and organizer_id is null and event_id is null;
  if v_id is null then
    begin
      insert into public.ledger_accounts (kind)
      values (p_kind)
      returning id into v_id;
    exception
      when unique_violation then
        select id into v_id from public.ledger_accounts
        where kind = p_kind and organizer_id is null and event_id is null;
        if v_id is null then
          raise;
        end if;
    end;
  end if;
  return v_id;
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
    v_outcome := case when v_hold_active then 'issued' else 'late_paid' end;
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

revoke all on function private.ensure_ledger_account(public.ledger_account_kind, uuid, uuid) from public, anon, authenticated;
revoke all on function private.mark_order_paid(text, int, text) from public, anon, authenticated;
