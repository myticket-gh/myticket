-- Second review of payout release. Does not edit the earlier 013 migrations.
-- A transfer that has been 'sending' for 15 minutes is old enough to verify again.
-- That age is long enough that a transfer still on the way to Paystack is not settled twice.

alter table public.payout_transfers
  add column if not exists sending_since timestamptz;

create or replace function public.apply_transfer_result(p_reference text, p_outcome text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
  v_event uuid;
  v_next text;
  v_retry uuid;
begin
  select * into v_row from public.payout_transfers where reference = p_reference for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found', 'retry', false);
  end if;

  if p_outcome = 'pending' then
    update public.payout_transfers set status = 'pending' where id = v_row.id;
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'outcome', 'pending');
  end if;

  if p_outcome = 'success' then
    update public.payout_transfers set status = 'sent', sending_since = null where id = v_row.id;
    select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
    begin
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'email',
        'payout_sent',
        pg_catalog.jsonb_build_object(
          'subject', 'Payout sent',
          'text', 'Your payout is on its way.',
          'reference', p_reference,
          'amount_pesewas', v_row.amount_pesewas,
          'event_id', v_event
        ),
        'payout-sent:' || p_reference
      );
    exception
      when unique_violation then
        null;
    end;
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'outcome', 'success');
  end if;

  if p_outcome not in ('failed', 'reversed') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_outcome', 'retry', false);
  end if;

  if v_row.status in ('sending', 'sent', 'pending', 'blocked') then
    perform private.return_transfer_to_held(v_row);
  end if;
  update public.payout_transfers set status = p_outcome, sending_since = null where id = v_row.id;

  if v_row.attempt_no >= 2 then
    update public.payouts set status = 'in_review', amount_pesewas = v_row.amount_pesewas
    where id = v_row.payout_id;
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'review', true);
  end if;

  select t.id into v_retry
  from public.payout_transfers t
  where t.payout_id = v_row.payout_id
    and t.attempt_no >= 2
  limit 1;

  if v_retry is not null then
    update public.payout_transfers
    set amount_pesewas = v_row.amount_pesewas
    where id = v_retry and status = 'scheduled';
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'review', false);
  end if;

  v_next := 'po' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.payout_transfers (
    payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind, attempt_no
  ) values (
    v_row.payout_id, v_row.organizer_id, v_next, 'scheduled',
    v_row.amount_pesewas, v_row.recipient_code, v_row.recipient_kind, 2
  );
  return pg_catalog.jsonb_build_object(
    'ok', true, 'retry', true, 'review', false, 'reference', v_next
  );
end;
$fn$;

create or replace function public.prepare_transfer_chunks(p_id uuid, p_chunks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
  v_chunk jsonb;
  v_index int := 0;
  v_reference text;
  v_amount int;
begin
  select * into v_row from public.payout_transfers where id = p_id for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if pg_catalog.jsonb_array_length(p_chunks) = 0 then
    update public.payout_transfers
    set status = 'scheduled', sending_since = null
    where id = p_id;
    return pg_catalog.jsonb_build_object('ok', true, 'chunks', 0);
  end if;
  for v_chunk in select * from pg_catalog.jsonb_array_elements(p_chunks)
  loop
    v_reference := v_chunk->>'reference';
    v_amount := (v_chunk->>'amount')::int;
    if v_index = 0 then
      update public.payout_transfers
      set reference = v_reference,
          amount_pesewas = v_amount,
          status = 'sending',
          sending_since = pg_catalog.now()
      where id = p_id;
    else
      insert into public.payout_transfers (
        payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind, attempt_no
      ) values (
        v_row.payout_id, v_row.organizer_id, v_reference, 'scheduled',
        v_amount, v_row.recipient_code, v_row.recipient_kind, v_row.attempt_no
      );
    end if;
    v_index := v_index + 1;
  end loop;
  return pg_catalog.jsonb_build_object('ok', true, 'chunks', v_index);
end;
$fn$;

drop function if exists public.claim_transfer_chunk(text);

create function public.claim_transfer_chunk(p_reference text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  update public.payout_transfers
  set status = 'sending', sending_since = pg_catalog.now()
  where reference = p_reference and status = 'scheduled'
  returning id into v_id;
  return v_id is not null;
end;
$fn$;

drop function if exists public.claim_scheduled_transfers();

create function public.claim_scheduled_transfers()
returns table (
  id uuid,
  reference text,
  amount_pesewas int,
  recipient_code text,
  organizer_id uuid,
  payout_id uuid,
  attempt_no int,
  recipient_kind text
)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('myticket-payout-send')::bigint);
  return query
  with picked as (
    select t.id
    from public.payout_transfers t
    where t.status = 'scheduled'
    order by t.created_at
    for update
  )
  update public.payout_transfers u
  set status = 'sending', sending_since = pg_catalog.now()
  from picked
  where u.id = picked.id
  returning u.id, u.reference, u.amount_pesewas, u.recipient_code, u.organizer_id, u.payout_id, u.attempt_no, u.recipient_kind;
end;
$fn$;

create or replace function public.record_post_release_refund(
  p_order_id uuid, p_amount int, p_paystack_balance int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  c_safety constant int := 200000;
  v_order public.orders%rowtype;
  v_open int;
  v_room int;
  v_request int;
  v_refunded int;
  v_waiting int;
  v_recv uuid;
  v_payable uuid;
  v_payment uuid;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1 from public.ledger_journals j
    where j.event_id = v_order.event_id and j.kind = 'payout_released'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_released');
  end if;

  v_request := least(greatest(p_amount, 0), greatest(coalesce(v_order.ticket_pesewas, 0), 0));
  v_open := greatest(private.organizer_debt_pesewas(v_order.organizer_id), 0);
  v_room := greatest(c_safety - v_open, 0);
  v_refunded := least(v_request, v_room, greatest(coalesce(p_paystack_balance, 0), 0));
  v_waiting := v_request - v_refunded;

  select p.id into v_payment
  from public.payments p
  where p.order_id = p_order_id
  limit 1;

  if v_request > 0 then
    v_recv := private.ensure_ledger_account('organizer_debt_receivable');
    v_payable := private.ensure_ledger_account('refunds_payable');
    perform private.post_ledger_journal(
      'debt-refund-' || p_order_id::text,
      'organizer_debt_opened',
      v_order.organizer_id,
      v_order.event_id,
      null,
      null,
      pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'account_id', v_recv, 'debit_pesewas', v_request, 'credit_pesewas', 0
        ),
        pg_catalog.jsonb_build_object(
          'account_id', v_payable, 'debit_pesewas', 0, 'credit_pesewas', v_request
        )
      )
    );
  end if;

  insert into public.organizer_debts (organizer_id)
  select v_order.organizer_id
  where v_request > 0
    and not exists (
      select 1 from public.organizer_debts d where d.organizer_id = v_order.organizer_id
    );

  if v_request > 0 and not exists (
    select 1 from public.refunds r
    where r.order_id = p_order_id and r.reason = 'post_release'
  ) then
    if v_refunded > 0 then
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (p_order_id, v_payment, v_refunded, false, 'post_release', 'recorded');
    end if;
    if v_waiting > 0 then
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (p_order_id, v_payment, v_waiting, false, 'post_release', 'needs_attention');
    end if;
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.debt_opened', 'order',
    pg_catalog.jsonb_build_object(
      'order_id', p_order_id, 'debt_pesewas', v_request, 'refunded_pesewas', v_refunded
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'refunded_pesewas', v_refunded,
    'waiting_pesewas', v_waiting,
    'debt_pesewas', v_request,
    'buyer_state', case when v_waiting > 0 then 'in_progress' else 'refunded' end
  );
end;
$fn$;

create or replace function public.record_post_release_refund_for_payment(
  p_reference text, p_amount int, p_paystack_balance int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_order uuid;
begin
  select p.order_id into v_order
  from public.payments p
  where p.reference = p_reference;
  if v_order is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return public.record_post_release_refund(v_order, p_amount, p_paystack_balance);
end;
$fn$;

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
  where e.organizer_id = p_organizer_id
    and not exists (
      select 1 from public.payouts p
      where p.event_id = e.id
        and p.status = 'in_review'
        and not exists (
          select 1 from public.ledger_journals j
          where j.event_id = e.id and j.kind = 'payout_released'
        )
    );

  select coalesce(sum(e.credit_pesewas - e.debit_pesewas), 0)::int into v_paid_out
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where j.organizer_id = p_organizer_id
    and a.kind = 'payouts_paid';

  select coalesce(sum(p.amount_pesewas), 0)::int into v_in_review
  from public.payouts p
  where p.organizer_id = p_organizer_id
    and p.status = 'in_review'
    and p.event_id is not null
    and not exists (
      select 1 from public.ledger_journals j
      where j.event_id = p.event_id and j.kind = 'payout_released'
    );

  return jsonb_build_object(
    'held_pesewas', v_held,
    'paid_out_pesewas', v_paid_out,
    'in_review_pesewas', v_in_review
  );
end;
$$;

create or replace function public.list_stuck_transfers()
returns table (reference text, amount_pesewas int)
language sql
security definer
set search_path = ''
as $$
  select t.reference, t.amount_pesewas
  from public.payout_transfers t
  where t.status = 'sending'
    and t.reference is not null
    and coalesce(t.sending_since, t.created_at) <= pg_catalog.now() - interval '15 minutes'
  order by coalesce(t.sending_since, t.created_at)
  limit 20;
$$;

create or replace function public.transfer_expected_amount(p_reference text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select t.amount_pesewas
  from public.payout_transfers t
  where t.reference = p_reference;
$$;

create or replace function public.hold_transfer_mismatch(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
begin
  select * into v_row from public.payout_transfers where reference = p_reference for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.payout_transfers
  set status = 'needs_attention', sending_since = null
  where id = v_row.id;
  update public.payouts
  set status = 'in_review', amount_pesewas = v_row.amount_pesewas
  where id = v_row.payout_id;
  begin
    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'transfer_amount_mismatch',
      pg_catalog.jsonb_build_object(
        'subject', 'Transfer needs a look',
        'text', 'A transfer amount did not match what we sent. Nothing more was paid.',
        'reference', p_reference
      ),
      'transfer-mismatch:' || p_reference
    );
  exception
    when unique_violation then
      null;
  end;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function public.apply_transfer_result(text, text) from public, anon, authenticated;
revoke all on function public.prepare_transfer_chunks(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.claim_transfer_chunk(text) from public, anon, authenticated;
revoke all on function public.claim_scheduled_transfers() from public, anon, authenticated;
revoke all on function public.record_post_release_refund(uuid, int, int) from public, anon, authenticated;
revoke all on function public.record_post_release_refund_for_payment(text, int, int) from public, anon, authenticated;
revoke all on function public.organizer_money_summary(uuid) from public, anon, authenticated;
revoke all on function public.list_stuck_transfers() from public, anon, authenticated;
revoke all on function public.transfer_expected_amount(text) from public, anon, authenticated;
revoke all on function public.hold_transfer_mismatch(text) from public, anon, authenticated;

grant execute on function public.apply_transfer_result(text, text) to service_role;
grant execute on function public.prepare_transfer_chunks(uuid, jsonb) to service_role;
grant execute on function public.claim_transfer_chunk(text) to service_role;
grant execute on function public.claim_scheduled_transfers() to service_role;
grant execute on function public.record_post_release_refund(uuid, int, int) to service_role;
grant execute on function public.record_post_release_refund_for_payment(text, int, int) to service_role;
grant execute on function public.organizer_money_summary(uuid) to authenticated, service_role;
grant execute on function public.list_stuck_transfers() to service_role;
grant execute on function public.transfer_expected_amount(text) to service_role;
grant execute on function public.hold_transfer_mismatch(text) to service_role;
