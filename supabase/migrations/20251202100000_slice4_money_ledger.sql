-- Slice 4 step 1: double-entry ledger, held balances, reconciliation hooks.

create type public.ledger_account_kind as enum (
  'buyer_payment_clearing',
  'organizer_held',
  'organizer_payable',
  'organizer_debt_receivable',
  'refund_reserve',
  'platform_fee_revenue',
  'paystack_fee_liability',
  'refunds_payable',
  'payouts_paid'
);

create table public.ledger_journals (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null,
  organizer_id uuid references public.organizers(id),
  event_id uuid references public.events(id),
  payment_id uuid references public.payments(id),
  refund_id uuid references public.refunds(id),
  created_at timestamptz not null default now()
);

truncate table public.ledger_entries, public.ledger_accounts restart identity cascade;

alter table public.ledger_accounts
  add column kind public.ledger_account_kind not null,
  add column event_id uuid references public.events(id),
  alter column organizer_id drop not null;

create unique index ledger_accounts_system_kind
  on public.ledger_accounts (kind)
  where organizer_id is null and event_id is null;

create unique index ledger_accounts_org_event_held
  on public.ledger_accounts (organizer_id, event_id)
  where kind = 'organizer_held';

alter table public.ledger_entries
  add column journal_id uuid references public.ledger_journals(id) on delete restrict,
  add column debit_pesewas int not null default 0 check (debit_pesewas >= 0),
  add column credit_pesewas int not null default 0 check (credit_pesewas >= 0),
  add constraint ledger_entries_one_side check (
    (debit_pesewas > 0 and credit_pesewas = 0) or (credit_pesewas > 0 and debit_pesewas = 0)
  );

alter table public.ledger_accounts force row level security;
alter table public.ledger_entries force row level security;
alter table public.ledger_journals enable row level security;
alter table public.ledger_journals force row level security;

create policy "ledger_journals_select" on public.ledger_journals for select to authenticated
  using (
    public.is_platform_admin()
    or organizer_id in (select private.organizer_ids_for_profile())
  );

create policy "ledger_journals_deny_write" on public.ledger_journals for all to authenticated
  using (false) with check (false);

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
      insert into public.ledger_accounts (kind, organizer_id, event_id)
      values (p_kind, p_organizer_id, p_event_id)
      returning id into v_id;
    end if;
    return v_id;
  end if;

  select id into v_id from public.ledger_accounts
  where kind = p_kind and organizer_id is null and event_id is null;
  if v_id is null then
    insert into public.ledger_accounts (kind)
    values (p_kind)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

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
  v_debit int;
  v_credit int;
  v_line jsonb;
  v_account_id uuid;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  select id into v_journal_id from public.ledger_journals where idempotency_key = p_idempotency_key;
  if v_journal_id is not null then
    return v_journal_id;
  end if;

  v_debit := 0;
  v_credit := 0;
  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_debit := v_debit + coalesce((v_line->>'debit_pesewas')::int, 0);
    v_credit := v_credit + coalesce((v_line->>'credit_pesewas')::int, 0);
  end loop;
  if v_debit <> v_credit then
    raise exception 'journal does not balance' using errcode = '23514';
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

create or replace function private.ledger_system_balance_pesewas(p_kind public.ledger_account_kind)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(e.credit_pesewas) - sum(e.debit_pesewas), 0)::int
  from public.ledger_entries e
  join public.ledger_accounts a on a.id = e.account_id
  where a.kind = p_kind and a.organizer_id is null and a.event_id is null;
$$;

create or replace function private.event_held_balance_pesewas(p_event_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(e.credit_pesewas) - sum(e.debit_pesewas), 0)::int
  from public.ledger_entries e
  join public.ledger_accounts a on a.id = e.account_id
  where a.kind = 'organizer_held' and a.event_id = p_event_id;
$$;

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
      and r.status in ('recorded', 'sent', 'failed')
  )
  select
    private.event_held_balance_pesewas(p_event_id) as ledger_held_pesewas,
  (select face from paid) - (select held_refunds from refunds) as expected_held_pesewas,
    (select face from paid) as orders_face_paid_pesewas,
    (select held_refunds from refunds) as refunds_from_held_pesewas,
    private.event_held_balance_pesewas(p_event_id)
      <> ((select face from paid) - (select held_refunds from refunds)) as mismatch;
$$;

create or replace function private.ledger_post_payment_verified(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_clearing uuid;
  v_held uuid;
  v_reserve uuid;
  v_platform uuid;
  v_paystack uuid;
  v_reserve_amt int;
  v_platform_booking int;
  v_lines jsonb;
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null or v_payment.status is distinct from 'verified' then
    return;
  end if;
  if v_payment.order_id is null then
    return;
  end if;
  select * into v_order from public.orders where id = v_payment.order_id;
  if v_order.id is null or v_order.status is distinct from 'paid' then
    return;
  end if;

  v_clearing := private.ensure_ledger_account('buyer_payment_clearing');
  v_held := private.ensure_ledger_account('organizer_held', v_order.organizer_id, v_order.event_id);
  v_reserve := private.ensure_ledger_account('refund_reserve');
  v_platform := private.ensure_ledger_account('platform_fee_revenue');
  v_paystack := private.ensure_ledger_account('paystack_fee_liability');

  v_reserve_amt := least((v_order.ticket_pesewas + 99) / 100, v_order.booking_fee_pesewas);
  v_platform_booking := v_order.booking_fee_pesewas - v_reserve_amt;

  v_lines := jsonb_build_array(
    jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_payment.amount_pesewas, 'credit_pesewas', 0),
    jsonb_build_object('account_id', v_held, 'debit_pesewas', 0, 'credit_pesewas', v_order.ticket_pesewas),
    jsonb_build_object('account_id', v_reserve, 'debit_pesewas', 0, 'credit_pesewas', v_reserve_amt),
    jsonb_build_object('account_id', v_platform, 'debit_pesewas', 0, 'credit_pesewas', v_platform_booking),
    jsonb_build_object('account_id', v_paystack, 'debit_pesewas', 0, 'credit_pesewas', v_order.payment_fee_pesewas)
  );

  perform private.post_ledger_journal(
    'pay:' || v_payment.reference,
    'order_paid',
    v_order.organizer_id,
    v_order.event_id,
    v_payment.id,
    null,
    v_lines
  );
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
begin
  select * into v_refund from public.refunds where id = p_refund_id;
  if v_refund.id is null or v_refund.status not in ('recorded', 'sent', 'failed') then
    return;
  end if;

  select * into v_payment from public.payments where id = v_refund.payment_id;
  if v_payment.id is null then
    return;
  end if;

  v_clearing := private.ensure_ledger_account('buyer_payment_clearing');
  v_refunds := private.ensure_ledger_account('refunds_payable');

  if v_refund.order_id is not null then
    select * into v_order from public.orders where id = v_refund.order_id;
  end if;

  if v_refund.reason = 'duplicate'
     or (v_refund.includes_fees and v_refund.reason in ('duplicate', 'amount_mismatch')) then
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_refund.amount_pesewas, 'credit_pesewas', 0),
      jsonb_build_object('account_id', v_refunds, 'debit_pesewas', 0, 'credit_pesewas', v_refund.amount_pesewas)
    );
    perform private.post_ledger_journal(
      'refund:' || v_refund.id::text,
      'refund_recorded',
      coalesce(v_order.organizer_id, v_payment.organizer_id),
      v_order.event_id,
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

  if v_refund.order_id is not null and v_order.status = 'paid' and v_refund.includes_fees = false then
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
  end if;
end;
$$;

create or replace function private.ledger_post_refund_recorded()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.ledger_post_refund_by_id(new.id);
  return new;
end;
$$;

drop trigger if exists ledger_refund_recorded on public.refunds;
create trigger ledger_refund_recorded
  after insert on public.refunds
  for each row execute function private.ledger_post_refund_recorded();

create or replace function private.ledger_post_pack_verified(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_pack public.organizer_free_ticket_packs%rowtype;
  v_clearing uuid;
  v_reserve uuid;
  v_platform uuid;
  v_paystack uuid;
  v_lines jsonb;
  v_reserve_amt int;
  v_platform_booking int;
  v_booking int;
  v_payment_fee int;
  v_quote jsonb;
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null or v_payment.status is distinct from 'verified' then
    return;
  end if;
  if v_payment.reference is null or v_payment.reference not like 'pk_%' then
    return;
  end if;
  select * into v_pack from public.organizer_free_ticket_packs where payment_reference = v_payment.reference;
  if v_pack.id is null or v_pack.status is distinct from 'recorded' then
    return;
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_pack.price_pesewas,
    'quantity', 1,
    'admits_count', 1
  )));
  v_booking := (v_quote->>'booking_fee_pesewas')::int;
  v_payment_fee := (v_quote->>'payment_fee_pesewas')::int;

  v_clearing := private.ensure_ledger_account('buyer_payment_clearing');
  v_reserve := private.ensure_ledger_account('refund_reserve');
  v_platform := private.ensure_ledger_account('platform_fee_revenue');
  v_paystack := private.ensure_ledger_account('paystack_fee_liability');

  v_reserve_amt := least((v_pack.price_pesewas + 99) / 100, v_booking);
  v_platform_booking := v_booking - v_reserve_amt;

  v_lines := jsonb_build_array(
    jsonb_build_object('account_id', v_clearing, 'debit_pesewas', v_pack.buyer_total_pesewas, 'credit_pesewas', 0),
    jsonb_build_object('account_id', v_platform, 'debit_pesewas', 0, 'credit_pesewas', v_pack.price_pesewas + v_platform_booking),
    jsonb_build_object('account_id', v_reserve, 'debit_pesewas', 0, 'credit_pesewas', v_reserve_amt),
    jsonb_build_object('account_id', v_paystack, 'debit_pesewas', 0, 'credit_pesewas', v_payment_fee)
  );

  perform private.post_ledger_journal(
    'pack:' || v_payment.reference,
    'pack_paid',
    v_pack.organizer_id,
    v_pack.event_id,
    v_payment.id,
    null,
    v_lines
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
  v_refund_id uuid;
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
    values (v_order.id, v_payment.id, v_order.buyer_total_pesewas, true, 'duplicate', 'recorded')
    returning id into v_refund_id;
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
  values (v_order.id, v_payment.id, v_order.ticket_pesewas, false, 'late', 'recorded')
  returning id into v_refund_id;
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

create or replace function private.mark_pack_paid(p_reference text, p_amount int, p_currency text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pack public.organizer_free_ticket_packs%rowtype;
  v_payment public.payments%rowtype;
  v_refunded int;
begin
  select * into v_pack
  from public.organizer_free_ticket_packs
  where payment_reference = p_reference
  for update;
  if v_pack.id is null then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;
  select * into v_payment from public.payments where reference = p_reference for update;
  if v_payment.id is null then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;

  if p_currency is distinct from 'GHS' or p_amount is distinct from v_pack.buyer_total_pesewas then
    select amount_pesewas into v_refunded
    from public.refunds
    where payment_id = v_payment.id and reason = 'amount_mismatch'
    limit 1;
    if v_refunded is null then
      insert into public.refunds (payment_id, amount_pesewas, includes_fees, reason, status)
      values (v_payment.id, p_amount, true, 'amount_mismatch', 'recorded');
      return jsonb_build_object('ok', false, 'result', 'amount_mismatch', 'refund_pesewas', p_amount, 'includes_fees', true);
    end if;
    return jsonb_build_object('ok', false, 'result', 'amount_mismatch');
  end if;

  if v_pack.status = 'recorded' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop');
  end if;

  update public.organizer_free_ticket_packs
  set tickets_bought = pack_size, status = 'recorded'
  where id = v_pack.id;
  update public.payments
  set status = 'verified', verified_at = pg_catalog.now()
  where id = v_payment.id;
  perform private.ledger_post_pack_verified(v_payment.id);
  return jsonb_build_object('ok', true, 'result', 'pack_recorded');
end;
$$;

create or replace function public.organizer_money_summary(p_organizer_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_held int;
  v_paid_out int;
  v_in_review int;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role not in ('postgres', 'service_role')
     and p_organizer_id not in (select private.organizer_ids_for_profile())
     and not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(sum(private.event_held_balance_pesewas(e.id)), 0)::int into v_held
  from public.events e
  where e.organizer_id = p_organizer_id;

  v_paid_out := 0;
  v_in_review := 0;

  return jsonb_build_object(
    'held_pesewas', v_held,
    'paid_out_pesewas', v_paid_out,
    'in_review_pesewas', v_in_review
  );
end;
$$;

create or replace function public.organizer_event_money(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_role text;
  v_held int;
  v_sold int;
  v_face int;
  v_tickets int;
  v_recon record;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role not in ('postgres', 'service_role')
     and v_event.organizer_id not in (select private.organizer_ids_for_profile())
     and not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_held := private.event_held_balance_pesewas(p_event_id);
  select
    coalesce(sum(oi.quantity), 0)::int,
    coalesce(sum(o.ticket_pesewas), 0)::int
  into v_tickets, v_face
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.status = 'paid';

  select * into v_recon from private.reconcile_event_money(p_event_id);

  return jsonb_build_object(
    'ok', true,
    'held_pesewas', v_held,
    'tickets_sold', v_tickets,
    'face_sold_pesewas', v_face,
    'reconcile_mismatch', v_recon.mismatch,
    'expected_held_pesewas', v_recon.expected_held_pesewas
  );
end;
$$;

revoke all on function private.ensure_ledger_account(public.ledger_account_kind, uuid, uuid) from public, anon, authenticated;
revoke all on function private.post_ledger_journal(text, text, uuid, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function private.ledger_system_balance_pesewas(public.ledger_account_kind) from public, anon, authenticated;
revoke all on function private.event_held_balance_pesewas(uuid) from public, anon, authenticated;
revoke all on function private.reconcile_event_money(uuid) from public, anon, authenticated;
revoke all on function private.ledger_post_payment_verified(uuid) from public, anon, authenticated;
revoke all on function private.ledger_post_pack_verified(uuid) from public, anon, authenticated;

grant execute on function public.organizer_money_summary(uuid) to authenticated, service_role;
grant execute on function public.organizer_event_money(uuid) to authenticated, service_role;

-- backfill existing money movements
do $$
declare
  r record;
begin
  for r in
    select p.id from public.payments p
    join public.orders o on o.id = p.order_id
    where p.status = 'verified' and o.status = 'paid'
  loop
    perform private.ledger_post_payment_verified(r.id);
  end loop;

  for r in select id from public.refunds
  loop
    perform private.ledger_post_refund_by_id(r.id);
  end loop;

  for r in
    select p.id from public.payments p
    where p.status = 'verified' and p.reference like 'pk_%'
  loop
    perform private.ledger_post_pack_verified(r.id);
  end loop;
end $$;