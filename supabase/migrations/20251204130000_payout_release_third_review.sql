-- Third review. A transfer Paystack cannot verify is reviewed after 30 sweep
-- failures or 24 hours in 'sending', whichever comes first. The 24 hours leave
-- room for a Paystack outage. Money is not returned here: a later Paystack
-- result can still be applied. An unknown Paystack balance does not pretend
-- to be GH¢500,000; the ticket price and the GH¢2,000 room still cap the refund.

alter table public.payout_transfers
  add column if not exists verify_failures int not null default 0;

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
    perform public.record_transfer_fee(v_row.id);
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

  -- needs_attention is a transfer we could not verify. A later Paystack
  -- failure still returns the money. The review itself does not.
  if v_row.status in ('sending', 'sent', 'pending', 'blocked', 'needs_attention') then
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

create or replace function public.note_stuck_verify_failure(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  c_max_failures constant int := 30;
  v_row public.payout_transfers%rowtype;
  v_attempts int;
  v_old boolean;
begin
  select * into v_row from public.payout_transfers where reference = p_reference for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.status is distinct from 'sending' then
    return pg_catalog.jsonb_build_object('ok', true, 'escalated', false);
  end if;

  v_attempts := coalesce(v_row.verify_failures, 0) + 1;
  v_old := coalesce(v_row.sending_since, v_row.created_at) <= pg_catalog.now() - interval '24 hours';
  update public.payout_transfers
  set verify_failures = v_attempts
  where id = v_row.id;

  if v_attempts < c_max_failures and not v_old then
    return pg_catalog.jsonb_build_object('ok', true, 'escalated', false, 'attempts', v_attempts);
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
      'transfer_unverified',
      pg_catalog.jsonb_build_object(
        'subject', 'Transfer needs a look',
        'text', 'A payout transfer could not be confirmed with Paystack. Nothing more was sent.',
        'reference', p_reference
      ),
      'transfer-unverified:' || p_reference
    );
  exception
    when unique_violation then
      null;
  end;
  return pg_catalog.jsonb_build_object('ok', true, 'escalated', true, 'attempts', v_attempts);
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
  -- Null means the live Paystack balance is unknown. Do not treat that as zero
  -- and do not invent a ceiling. A known balance still caps the covered part.
  v_refunded := least(v_request, v_room);
  if p_paystack_balance is not null then
    v_refunded := least(v_refunded, greatest(p_paystack_balance, 0));
  end if;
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

create or replace function public.note_post_release_stop_blocked(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  update public.refunds r
  set status = 'needs_attention'
  from public.payments p
  where p.reference = p_reference
    and r.payment_id = p.id
    and r.status in ('recorded', 'failed', 'sent');
  begin
    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'post_release_stop_blocked',
      pg_catalog.jsonb_build_object(
        'subject', 'Refund needs a look',
        'text', 'A refund after payout could not be recorded. Nothing was sent to Paystack.',
        'reference', p_reference
      ),
      'post-release-stop:' || p_reference
    );
  exception
    when unique_violation then
      null;
  end;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.decide_transfer_approval(
  p_reference text, p_amount int, p_recipient text, p_organizer_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
begin
  select * into v_row
  from public.payout_transfers
  where reference = p_reference
  for update;

  if v_row.id is null
     or v_row.status not in ('scheduled', 'sending')
     or v_row.amount_pesewas is distinct from p_amount
     or v_row.recipient_code is distinct from p_recipient then
    begin
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'email',
        'transfer_approval_rejected',
        pg_catalog.jsonb_build_object(
          'subject', 'Transfer approval rejected',
          'text', 'A transfer approval did not match a payout. Nothing was paid.',
          'reference', p_reference
        ),
        'transfer-approval-rejected:' || p_reference
      );
    exception
      when unique_violation then
        null;
    end;
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rejected', 'status', 400);
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.transfer_approved', p_reference,
    pg_catalog.jsonb_build_object(
      'reference', p_reference,
      'amount_pesewas', p_amount,
      'organizer_id', v_row.organizer_id
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'reason', 'approved', 'status', 200);
end;
$fn$;

revoke all on function public.apply_transfer_result(text, text) from public, anon, authenticated;
revoke all on function public.note_stuck_verify_failure(text) from public, anon, authenticated;
revoke all on function public.record_post_release_refund(uuid, int, int) from public, anon, authenticated;
revoke all on function public.note_post_release_stop_blocked(text) from public, anon, authenticated;
revoke all on function public.decide_transfer_approval(text, int, text, uuid) from public, anon, authenticated;

grant execute on function public.apply_transfer_result(text, text) to service_role;
grant execute on function public.note_stuck_verify_failure(text) to service_role;
grant execute on function public.record_post_release_refund(uuid, int, int) to service_role;
grant execute on function public.note_post_release_stop_blocked(text) to service_role;
grant execute on function public.decide_transfer_approval(text, int, text, uuid) to service_role;
