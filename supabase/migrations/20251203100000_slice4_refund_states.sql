-- Refund states, a stable Paystack reference, and the open-refund rule.
-- New migration only. Existing migrations are unchanged.

alter table public.refunds
  add column if not exists refund_reference text,
  add column if not exists provider_refund_id text,
  add column if not exists provider_status text,
  add column if not exists last_error text,
  add column if not exists decided_by uuid,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists refunds_reference_key
  on public.refunds (refund_reference) where refund_reference is not null;

alter table public.refund_items
  add column if not exists ticket_id uuid references public.tickets(id),
  add column if not exists amount_pesewas int;

create unique index if not exists refund_items_one_ticket
  on public.refund_items (ticket_id) where ticket_id is not null;

drop index if exists public.refunds_one_reason_per_payment;
create unique index refunds_one_reason_per_payment
  on public.refunds (payment_id, reason)
  where payment_id is not null
    and reason in ('duplicate', 'late', 'coupon_exhausted', 'amount_mismatch', 'event_cancelled');


create or replace function private.note_refund_result(p_reference text, p_amount int, p_ok boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_tries int;
begin
  select * into v_payment from public.payments where reference = p_reference limit 1;
  if v_payment.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_refund from public.refunds where payment_id = v_payment.id order by created_at desc limit 1;
  if v_refund.id is null then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.missing', 'refund',
      pg_catalog.jsonb_build_object('reference', p_reference)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
  end if;
  if p_ok then
    update public.refunds
    set status = 'sent', next_try_at = null, updated_at = pg_catalog.now(), tries = greatest(tries, 1)
    where id = v_refund.id;
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.sent', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'sent')
    );
    return pg_catalog.jsonb_build_object('ok', true, 'status', 'sent');
  end if;
  v_tries := coalesce(v_refund.tries, 0) + 1;
  update public.refunds
  set status = 'failed',
      tries = v_tries,
      next_try_at = pg_catalog.now() + make_interval(mins => least(60, power(2, v_tries))::int),
      updated_at = pg_catalog.now()
  where id = v_refund.id;
  perform private.audit_log_insert_svc(
    null, 'system', 'refund.failed', 'refund',
    pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'failed', 'tries', v_tries)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'status', 'failed', 'tries', v_tries);
end;
$$;

drop function if exists public.list_due_refunds();
drop function if exists private.list_due_refunds();

create or replace function private.list_due_refunds()
returns table (reference text, amount_pesewas int, tries int, refund_reference text)
language sql
security definer
set search_path = ''
as $$
  select p.reference, r.amount_pesewas, r.tries, r.refund_reference
  from public.refunds r
  join public.payments p on p.id = r.payment_id
  where p.reference is not null
    and (
      (r.status = 'recorded' and r.created_at <= pg_catalog.now() - interval '2 minutes')
      or (r.status = 'failed' and (r.next_try_at is null or r.next_try_at <= pg_catalog.now()))
    )
  order by r.created_at
  limit 20;
$$;

create or replace function public.list_due_refunds()
returns table (reference text, amount_pesewas int, tries int, refund_reference text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.list_due_refunds();
$$;

create or replace function public.apply_refund_event(
  p_reference text,
  p_provider_refund_id text,
  p_provider_status text,
  p_amount int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refunds%rowtype;
  v_next text;
begin
  select * into v_refund from public.refunds
  where refund_reference = p_reference
     or id::text = replace(coalesce(p_reference, ''), 'rf-', '')
  order by created_at desc
  limit 1
  for update;
  if v_refund.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
  end if;
  if p_amount is not null and p_amount is distinct from v_refund.amount_pesewas then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.amount_mismatch', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'amount', p_amount)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'amount_mismatch');
  end if;
  v_next := case p_provider_status
    when 'processed' then 'succeeded'
    when 'failed' then 'failed'
    when 'needs-attention' then 'needs_attention'
    when 'pending' then 'sent'
    when 'processing' then 'sent'
    else null
  end;
  if v_next is null then
    return pg_catalog.jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if v_refund.status = 'succeeded' and v_next is distinct from 'succeeded' then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'status', v_refund.status);
  end if;
  if v_refund.status = v_next and v_refund.provider_status is not distinct from p_provider_status then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'status', v_refund.status);
  end if;
  update public.refunds
  set status = v_next,
      provider_status = p_provider_status,
      provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id),
      updated_at = pg_catalog.now()
  where id = v_refund.id;
  perform private.audit_log_insert_svc(
    null, 'system', 'refund.' || v_next, 'refund',
    pg_catalog.jsonb_build_object('id', v_refund.id, 'status', v_next)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'status', v_next);
end;
$$;

-- The balance trigger used to run as the organiser. Row security then hid the
-- system-account side of a balanced refund, so cancel looked unbalanced.
create or replace function private.ledger_assert_journal_balanced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_journal uuid;
  v_debit int;
  v_credit int;
begin
  if tg_op = 'INSERT' and new.journal_id is null then
    raise exception 'ledger entry requires journal_id' using errcode = '23502';
  end if;

  v_journal := coalesce(new.journal_id, old.journal_id);
  if v_journal is null then
    return coalesce(new, old);
  end if;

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

revoke all on function public.apply_refund_event(text, text, text, int) from public, anon, authenticated;
grant execute on function public.apply_refund_event(text, text, text, int) to service_role;
revoke all on function private.list_due_refunds() from public, anon, authenticated;
revoke all on function public.list_due_refunds() from public, anon, authenticated;
grant execute on function private.list_due_refunds() to service_role;
grant execute on function public.list_due_refunds() to service_role;

create or replace function private.reconcile_event_money(p_event_id uuid)
returns table (
  ledger_held_pesewas int,
  expected_held_pesewas int,
  orders_face_paid_pesewas int,
  refunds_from_held_pesewas int,
  mismatch boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with paid as (
    select coalesce(sum(ticket_pesewas), 0)::int as face
    from public.orders
    where event_id = p_event_id and status = 'paid'
  ),
  refunds as (
    select coalesce(sum(r.amount_pesewas), 0)::int as held_refunds
    from public.refunds r
    join public.orders o on o.id = r.order_id
    where o.event_id = p_event_id
      and o.status in ('paid', 'refunded', 'partly_refunded')
      and r.includes_fees = false
      and r.reason not in ('duplicate', 'late', 'amount_mismatch')
      and r.status in ('recorded', 'sent', 'succeeded', 'failed', 'needs_attention')
  )
  select
    private.event_held_balance_pesewas(p_event_id) as ledger_held_pesewas,
  (select face from paid) - (select held_refunds from refunds) as expected_held_pesewas,
    (select face from paid) as orders_face_paid_pesewas,
    (select held_refunds from refunds) as refunds_from_held_pesewas,
    private.event_held_balance_pesewas(p_event_id)
      <> ((select face from paid) - (select held_refunds from refunds)) as mismatch;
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


create or replace function public.clean_event_block(p_event_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_status public.event_status;
  v_ends timestamptz;
  v_paid int;
  v_qr int;
  v_open int;
  v_paid_tier int;
begin
  -- Disputes are not a table yet. Treat them as none. Re-test when 011/014 store disputes.
  select status, ends_at into v_status, v_ends
  from public.events
  where id = p_event_id;
  if v_status is null then
    return 'not_ended';
  end if;
  if v_status = 'cancelled' then
    return 'cancelled';
  end if;
  if v_ends is null or v_ends > pg_catalog.now() then
    return 'not_ended';
  end if;
  if v_ends > pg_catalog.now() - interval '72 hours' then
    return 'too_soon';
  end if;

  select count(*)::int into v_open
  from public.refunds r
  join public.orders o on o.id = r.order_id
  where o.event_id = p_event_id
    and r.status not in ('sent', 'succeeded', 'cancelled');
  if v_open > 0 then
    return 'open_refund';
  end if;

  select count(*)::int into v_paid_tier
  from public.ticket_tiers t
  where t.event_id = p_event_id and t.price_pesewas > 0;
  if v_paid_tier = 0 then
    return 'free';
  end if;

  select coalesce(pg_catalog.sum(o.face_value_pesewas), 0)::int into v_paid
  from public.orders o
  where o.event_id = p_event_id and o.status = 'paid';
  if v_paid < 50000 then
    return 'under_500';
  end if;

  select count(*)::int into v_qr
  from public.ticket_scans s
  join public.tickets t on t.id = s.ticket_id
  join public.orders o on o.id = t.order_id
  where o.event_id = p_event_id
    and s.admitted
    and s.counts_as_qr;
  if v_qr < 20 then
    return 'under_20_qr';
  end if;

  return 'ok';
end;
$fn$;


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
      begin
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (v_order_id, v_payment_id, p_amount, true, 'amount_mismatch', 'recorded');
        v_result := v_result || jsonb_build_object('refund_pesewas', p_amount, 'includes_fees', true);
      exception
        when unique_violation then
          null;
      end;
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

