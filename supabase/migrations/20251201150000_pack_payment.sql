-- Pack purchase is one Paystack payment, priced by the same fee function as tickets.
-- Tickets stay at 0 until mark_pack_paid sees the stored amount. D-170.

alter table public.organizer_free_ticket_packs
  add column if not exists idempotency_key text,
  add column if not exists payment_reference text;

create unique index if not exists packs_idempotency_key
  on public.organizer_free_ticket_packs (idempotency_key) where idempotency_key is not null;

create unique index if not exists packs_payment_reference
  on public.organizer_free_ticket_packs (payment_reference) where payment_reference is not null;

create or replace function private.start_pack_payment(
  p_event_id uuid,
  p_pack_size int,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_face int;
  v_quote jsonb;
  v_org uuid;
  v_existing public.organizer_free_ticket_packs%rowtype;
  v_id uuid;
  v_reference text;
  v_buyer int;
  v_role text;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;

  select * into v_existing
  from public.organizer_free_ticket_packs
  where idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id
    );
  end if;

  v_face := case p_pack_size
    when 50 then 2500
    when 100 then 5000
    when 150 then 7500
    when 250 then 12500
    else null
  end;
  if v_face is null then
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;

  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null then
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role not in ('postgres', 'service_role')
     and v_org not in (select private.organizer_ids_for_profile()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_face,
    'quantity', 1,
    'admits_count', 1
  )));
  v_buyer := (v_quote->>'buyer_total_pesewas')::int;
  v_reference := 'pk_' || replace(gen_random_uuid()::text, '-', '');

  begin
    insert into public.organizer_free_ticket_packs (
      organizer_id, event_id, pack_size, tickets_bought, tickets_used,
      price_pesewas, buyer_total_pesewas, status, idempotency_key, payment_reference
    ) values (
      v_org, p_event_id, p_pack_size, 0, 0,
      v_face, v_buyer, 'pending_payment', p_idempotency_key, v_reference
    ) returning id into v_id;
    insert into public.payments (
      organizer_id, reference, idempotency_key, status, amount_pesewas, currency, channel, provider
    ) values (
      v_org, v_reference, p_idempotency_key, 'pending', v_buyer, 'GHS', 'pack', 'paystack'
    );
  exception when unique_violation then
    select * into v_existing
    from public.organizer_free_ticket_packs
    where idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id
    );
  end;

  return jsonb_build_object(
    'ok', true,
    'replay', false,
    'reference', v_reference,
    'amount_pesewas', v_buyer,
    'ticket_pesewas', (v_quote->>'ticket_pesewas')::int,
    'booking_fee_pesewas', (v_quote->>'booking_fee_pesewas')::int,
    'payment_fee_pesewas', (v_quote->>'payment_fee_pesewas')::int,
    'pack_id', v_id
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
  return jsonb_build_object('ok', true, 'result', 'pack_recorded');
end;
$$;

create or replace function private.buy_free_pack(p_event_id uuid, p_pack_size int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return jsonb_build_object('ok', false, 'error', 'payment_required');
end;
$$;

create or replace function public.start_pack_payment(p_event_id uuid, p_pack_size int, p_idempotency_key text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.start_pack_payment(p_event_id, p_pack_size, p_idempotency_key);
$$;

create or replace function public.mark_pack_paid(p_reference text, p_amount int, p_currency text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.mark_pack_paid(p_reference, p_amount, p_currency);
$$;

revoke all on function private.start_pack_payment(uuid, int, text) from public, anon;
revoke all on function public.start_pack_payment(uuid, int, text) from public, anon;
grant execute on function private.start_pack_payment(uuid, int, text) to authenticated, service_role;
grant execute on function public.start_pack_payment(uuid, int, text) to authenticated, service_role;

revoke all on function private.mark_pack_paid(text, int, text) from public, anon, authenticated;
revoke all on function public.mark_pack_paid(text, int, text) from public, anon, authenticated;
grant execute on function private.mark_pack_paid(text, int, text) to service_role;
grant execute on function public.mark_pack_paid(text, int, text) to service_role;
