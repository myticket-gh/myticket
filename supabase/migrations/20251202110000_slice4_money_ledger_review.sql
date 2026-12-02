-- Slice 4 step 1 review fixes: idempotent duplicate webhooks, every refund journals,
-- grant hardening, journal balance trigger, reserve rounding documented (D-160 ceiling).

comment on function private.ledger_post_payment_verified(uuid) is
  'Refund reserve uses least((ticket_pesewas + 99) / 100, booking_fee_pesewas): ceiling of 1% of face, capped by the booking fee (D-160).';

create or replace function private.ledger_assert_journal_balanced()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_journal uuid;
  v_debit int;
  v_credit int;
begin
  v_journal := coalesce(new.journal_id, old.journal_id);
  select coalesce(sum(debit_pesewas), 0), coalesce(sum(credit_pesewas), 0)
  into v_debit, v_credit
  from public.ledger_entries
  where journal_id = v_journal;
  if v_debit <> v_credit then
    raise exception 'ledger journal % does not balance', v_journal using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists ledger_entries_journal_balanced on public.ledger_entries;
create constraint trigger ledger_entries_journal_balanced
  after insert or update or delete on public.ledger_entries
  deferrable initially deferred
  for each row execute function private.ledger_assert_journal_balanced();

create or replace function private.post_ledger_journal(
  p_idempotency_key text,
  p_kind text,
  p_organizer_id uuid,
  p_event_id uuid,
  p_payment_id uuid,
  p_refund_id uuid,
  p_lines jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_journal_id uuid;
  v_debit_new int;
  v_credit_new int;
  v_line jsonb;
  v_account_id uuid;
  v_stored record;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;

  v_debit_new := 0;
  v_credit_new := 0;
  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_debit_new := v_debit_new + coalesce((v_line->>'debit_pesewas')::int, 0);
    v_credit_new := v_credit_new + coalesce((v_line->>'credit_pesewas')::int, 0);
  end loop;
  if v_debit_new <> v_credit_new then
    raise exception 'journal does not balance' using errcode = '23514';
  end if;

  select id into v_journal_id from public.ledger_journals where idempotency_key = p_idempotency_key;
  if v_journal_id is not null then
    for v_line in select * from jsonb_array_elements(p_lines)
    loop
      v_account_id := (v_line->>'account_id')::uuid;
      select debit_pesewas, credit_pesewas into v_stored
      from public.ledger_entries
      where journal_id = v_journal_id and account_id = v_account_id
      limit 1;
      if v_stored is null
        or v_stored.debit_pesewas is distinct from coalesce((v_line->>'debit_pesewas')::int, 0)
        or v_stored.credit_pesewas is distinct from coalesce((v_line->>'credit_pesewas')::int, 0) then
        raise exception 'idempotency key % would post different lines', p_idempotency_key using errcode = '23505';
      end if;
    end loop;
    if (select count(*)::int from jsonb_array_elements(p_lines)) <>
       (select count(*)::int from public.ledger_entries where journal_id = v_journal_id) then
      raise exception 'idempotency key % line count differs', p_idempotency_key using errcode = '23505';
    end if;
    return v_journal_id;
  end if;

  insert into public.ledger_journals (
    idempotency_key, kind, organizer_id, event_id, payment_id, refund_id
  ) values (
    p_idempotency_key, p_kind, p_organizer_id, p_event_id, p_payment_id, p_refund_id
  ) returning id into v_journal_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_account_id := (v_line->>'account_id')::uuid;
    insert into public.ledger_entries (journal_id, account_id, debit_pesewas, credit_pesewas)
    values (
      v_journal_id,
      v_account_id,
      coalesce((v_line->>'debit_pesewas')::int, 0),
      coalesce((v_line->>'credit_pesewas')::int, 0)
    );
  end loop;
  return v_journal_id;
end;
$$;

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
  if v_refund.id is null or v_refund.status not in ('recorded', 'sent', 'failed') then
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
     or (v_refund.reason = 'paystack_refund' and v_refund.includes_fees) then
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
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_payment.amount_pesewas, 'credit_pesewas', 0),
      jsonb_build_object('account_id', v_refunds, 'debit_pesewas', 0, 'credit_pesewas', v_refund.amount_pesewas),
      jsonb_build_object('account_id', v_reserve, 'debit_pesewas', 0, 'credit_pesewas', v_reserve_amt),
      jsonb_build_object('account_id', v_platform, 'debit_pesewas', 0, 'credit_pesewas', v_platform_booking),
      jsonb_build_object('account_id', v_paystack, 'debit_pesewas', 0, 'credit_pesewas', v_order.payment_fee_pesewas)
    );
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

  if p_currency is distinct from 'GHS'
     or p_amount is distinct from v_payment.amount_pesewas
     or p_amount is distinct from v_order.buyer_total_pesewas then
    return jsonb_build_object('ok', false, 'result', 'amount_mismatch');
  end if;

  if v_payment.status = 'verified' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
  end if;

  if v_order.status = 'paid' then
    if exists (
      select 1 from public.refunds r
      where r.payment_id = v_payment.id and r.reason = 'duplicate'
    ) then
      return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'order_id', v_order.id);
    end if;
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
    perform private.ledger_post_payment_verified(v_payment.id);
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

revoke all on function private.ledger_post_refund_by_id(uuid) from public, anon, authenticated;
revoke all on function private.ledger_post_refund_recorded() from public, anon, authenticated;
revoke all on function private.ledger_assert_journal_balanced() from public, anon, authenticated;

revoke all on function public.organizer_money_summary(uuid) from public, anon;
revoke all on function public.organizer_event_money(uuid) from public, anon;

grant execute on function public.organizer_money_summary(uuid) to authenticated, service_role;
grant execute on function public.organizer_event_money(uuid) to authenticated, service_role;

-- backfill journals for refunds that never posted (orphan paystack_refund, coupon_exhausted, etc.)
do $$
declare
  r record;
begin
  for r in
    select rf.id
    from public.refunds rf
    where not exists (select 1 from public.ledger_journals j where j.refund_id = rf.id)
      and rf.status in ('recorded', 'sent', 'failed')
  loop
    perform private.ledger_post_refund_by_id(r.id);
  end loop;
end $$;