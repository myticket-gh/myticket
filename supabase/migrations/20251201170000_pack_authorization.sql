-- Remember the Paystack link for a pending pack so the same form can be sent again
-- without a second charge or a second pack row.

alter table public.organizer_free_ticket_packs
  add column if not exists authorization_url text;

create or replace function private.save_pack_authorization(p_reference text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_url is null or p_url not like 'https://checkout.paystack.com/%' then
    return;
  end if;
  update public.organizer_free_ticket_packs
  set authorization_url = p_url
  where payment_reference = p_reference
    and status = 'pending_payment';
end;
$$;

create or replace function public.save_pack_authorization(p_reference text, p_url text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.save_pack_authorization(p_reference, p_url);
$$;

revoke all on function private.save_pack_authorization(text, text) from public, anon, authenticated;
revoke all on function public.save_pack_authorization(text, text) from public, anon, authenticated;
grant execute on function private.save_pack_authorization(text, text) to service_role;
grant execute on function public.save_pack_authorization(text, text) to service_role;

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
  v_url text;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;

  select * into v_existing
  from public.organizer_free_ticket_packs
  where idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    v_url := case when v_existing.status = 'pending_payment' then v_existing.authorization_url else null end;
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id,
      'authorization_url', v_url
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
    v_url := case when v_existing.status = 'pending_payment' then v_existing.authorization_url else null end;
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id,
      'authorization_url', v_url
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
