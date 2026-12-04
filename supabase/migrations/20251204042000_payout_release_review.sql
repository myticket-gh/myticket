-- Review fixes for payout release. New migration only. Applied migrations are unchanged.
-- clean_event_block is not in this file.

alter table public.payout_transfers
  add column if not exists recipient_kind text;

create or replace function private.payout_transfer_set_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.recipient_kind is null then
    select t.recipient_kind into new.recipient_kind
    from public.payout_transfers t
    where t.payout_id = new.payout_id
      and t.recipient_kind is not null
    order by t.created_at
    limit 1;
  end if;
  if new.recipient_kind is null then
    select a.kind into new.recipient_kind
    from public.payout_accounts a
    where a.organizer_id = new.organizer_id
    order by a.created_at desc
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists payout_transfers_set_kind on public.payout_transfers;
create trigger payout_transfers_set_kind
  before insert on public.payout_transfers
  for each row execute function private.payout_transfer_set_kind();

-- A recorded post-release refund is booked by record_post_release_refund.
-- The ordinary refund trigger must not debit held a second time.
create or replace function private.ledger_post_refund_recorded()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reason = 'post_release' then
    return new;
  end if;
  perform private.ledger_post_refund_by_id(new.id);
  return new;
end;
$$;

create or replace function public.record_transfer_fee(p_transfer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_transfer public.payout_transfers%rowtype;
  v_event uuid;
  v_kind text;
  v_fee int;
  v_expense uuid;
  v_liability uuid;
begin
  select * into v_transfer from public.payout_transfers where id = p_transfer_id;
  if v_transfer.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select p.event_id into v_event from public.payouts p where p.id = v_transfer.payout_id;
  v_kind := v_transfer.recipient_kind;
  if v_kind is null then
    select a.kind into v_kind
    from public.payout_accounts a
    where a.organizer_id = v_transfer.organizer_id
    order by a.created_at desc
    limit 1;
  end if;
  v_fee := case when v_kind = 'bank' then 800 else 100 end;
  v_expense := private.ensure_ledger_account('transfer_fee_expense');
  v_liability := private.ensure_ledger_account('paystack_fee_liability');
  perform private.post_ledger_journal(
    'fee-' || p_transfer_id::text,
    'transfer_fee',
    v_transfer.organizer_id,
    v_event,
    null,
    null,
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'account_id', v_expense, 'debit_pesewas', v_fee, 'credit_pesewas', 0
      ),
      pg_catalog.jsonb_build_object(
        'account_id', v_liability, 'debit_pesewas', 0, 'credit_pesewas', v_fee
      )
    )
  );
  return pg_catalog.jsonb_build_object('ok', true, 'fee_pesewas', v_fee);
end;
$fn$;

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
    update public.payout_transfers set status = 'sent' where id = v_row.id;
    select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'email',
      'payout_sent',
      pg_catalog.jsonb_build_object(
        'subject', 'Payout sent',
        'text', 'Your payout is on its way.',
        'reference', p_reference,
        'amount_pesewas', v_row.amount_pesewas,
        'event_id', v_event
      )
    );
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'outcome', 'success');
  end if;

  if p_outcome not in ('failed', 'reversed') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_outcome', 'retry', false);
  end if;

  -- pending and blocked used to skip the return. Both have already left held.
  if v_row.status in ('sending', 'sent', 'pending', 'blocked') then
    perform private.return_transfer_to_held(v_row);
  end if;
  update public.payout_transfers set status = p_outcome where id = v_row.id;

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

create or replace function public.mark_transfer_sent(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
  v_event uuid;
  v_held uuid;
  v_paid uuid;
begin
  select * into v_row from public.payout_transfers where reference = p_reference for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.payout_transfers set status = 'sent' where id = v_row.id;
  if v_row.attempt_no >= 2 and v_row.amount_pesewas > 0 then
    select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
    if v_event is not null and exists (
      select 1 from public.ledger_journals j
      where j.event_id = v_event and j.kind = 'payout_returned'
    ) then
      v_held := private.ensure_ledger_account('organizer_held', v_row.organizer_id, v_event);
      v_paid := private.ensure_ledger_account('payouts_paid');
      perform private.post_ledger_journal(
        'retry-send-' || p_reference,
        'payout_released',
        v_row.organizer_id,
        v_event,
        null,
        null,
        pg_catalog.jsonb_build_array(
          pg_catalog.jsonb_build_object(
            'account_id', v_held, 'debit_pesewas', v_row.amount_pesewas, 'credit_pesewas', 0
          ),
          pg_catalog.jsonb_build_object(
            'account_id', v_paid, 'debit_pesewas', 0, 'credit_pesewas', v_row.amount_pesewas
          )
        )
      );
    end if;
  end if;
  perform public.record_transfer_fee(v_row.id);
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

-- Only the chunk about to be sent is 'sending'. The rest stay scheduled for this or the next window.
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
    update public.payout_transfers set status = 'scheduled' where id = p_id;
    return pg_catalog.jsonb_build_object('ok', true, 'chunks', 0);
  end if;
  for v_chunk in select * from pg_catalog.jsonb_array_elements(p_chunks)
  loop
    v_reference := v_chunk->>'reference';
    v_amount := (v_chunk->>'amount')::int;
    if v_index = 0 then
      update public.payout_transfers
      set reference = v_reference, amount_pesewas = v_amount, status = 'sending'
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

create or replace function public.claim_transfer_chunk(p_reference text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payout_transfers
  set status = 'sending'
  where reference = p_reference and status = 'scheduled';
$$;

-- A timeout stays sending until verify. 'blocked' used to drop the return.
create or replace function public.block_transfer(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.payout_transfers where id = p_id;
end;
$$;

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

  -- The organiser comes from our row. Paystack does not send it.
  if v_row.id is null
     or v_row.status not in ('scheduled', 'sending')
     or v_row.amount_pesewas is distinct from p_amount
     or v_row.recipient_code is distinct from p_recipient then
    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'email',
      'transfer_approval_rejected',
      pg_catalog.jsonb_build_object(
        'subject', 'Transfer approval rejected',
        'text', 'A transfer approval did not match a payout. Nothing was paid.',
        'reference', p_reference
      )
    );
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

create or replace function public.queue_transfer_approval_alert(p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'transfer_approval_rejected',
    pg_catalog.jsonb_build_object(
      'subject', 'Transfer approval rejected',
      'text', 'A transfer approval was not accepted. Nothing was paid.',
      'reason', coalesce(p_reason, '')
    )
  );
end;
$$;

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

  -- D-122: never ask Paystack for more than the order's ticket price.
  v_request := least(greatest(p_amount, 0), greatest(coalesce(v_order.ticket_pesewas, 0), 0));
  v_open := greatest(private.organizer_debt_pesewas(v_order.organizer_id), 0);
  v_room := greatest(c_safety - v_open, 0);
  v_refunded := least(v_request, v_room, greatest(coalesce(p_paystack_balance, 0), 0));
  v_waiting := v_request - v_refunded;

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
      insert into public.refunds (order_id, amount_pesewas, includes_fees, reason, status)
      values (p_order_id, v_refunded, false, 'post_release', 'recorded');
    end if;
    if v_waiting > 0 then
      insert into public.refunds (order_id, amount_pesewas, includes_fees, reason, status)
      values (p_order_id, v_waiting, false, 'post_release', 'needs_attention');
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

alter table public.outbox_messages
  add column if not exists dedupe_key text;

create unique index if not exists outbox_messages_dedupe_key
  on public.outbox_messages (dedupe_key)
  where dedupe_key is not null;

drop function if exists public.queue_daily_transfer_email();

create or replace function public.queue_daily_transfer_email(p_now timestamptz default pg_catalog.now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text;
  v_transfers jsonb;
  v_day date;
begin
  v_day := (p_now at time zone 'Africa/Accra')::date;
  if exists (
    select 1 from public.outbox_messages
    where channel = 'email'
      and template_id = 'daily_transfer_list'
      and (created_at at time zone 'Africa/Accra')::date = v_day
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.is_platform_owner
  limit 1;

  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'reference', t.reference,
      'amount_pesewas', t.amount_pesewas,
      'recipient_code', t.recipient_code,
      'organizer_id', t.organizer_id
    )
  ), '[]'::jsonb)
  into v_transfers
  from public.payout_transfers t
  where (t.created_at at time zone 'Africa/Accra')::date = v_day;

  begin
    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'daily_transfer_list',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_email, ''),
        'subject', 'Transfers today',
        'text', 'Daily list of payout transfers.',
        'transfers', v_transfers
      ),
      'daily-transfer:' || v_day::text
    );
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end;
$fn$;

create or replace function public.free_claim(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_buyer_name text, p_buyer_phone text, p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (
    select 1 from public.organizer_debts d
    where d.organizer_id = v_event.organizer_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'organizer_debt');
  end if;
  if not private.event_on_sale(v_event) then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  begin
    return private.free_claim(p_event_id, p_tier_id, p_quantity, p_buyer_name, p_buyer_phone, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

create or replace function private.refuse_limit_approval_while_debt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved'
     and old.status is distinct from 'approved'
     and exists (
       select 1 from public.organizer_debts d where d.organizer_id = new.organizer_id
     ) then
    raise exception 'organizer_debt' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_requests_debt on public.limit_requests;
create trigger limit_requests_debt
  before update on public.limit_requests
  for each row execute function private.refuse_limit_approval_while_debt();

create or replace function public.release_event_payout(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  c_bank_min constant int := 100000;
  c_qr_pct constant int := 30;
  c_carry constant int := 1000;
  v_event public.events%rowtype;
  v_account public.payout_accounts%rowtype;
  v_verify public.organizer_verifications%rowtype;
  v_org_name text;
  v_held int;
  v_face int;
  v_debt int;
  v_take int;
  v_net int;
  v_tickets int;
  v_scans int;
  v_reason text;
  v_held_acct uuid;
  v_paid_acct uuid;
  v_debt_acct uuid;
  v_lines jsonb;
  v_payout uuid;
  v_reference text;
  v_transfers int := 0;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'decision', 'review', 'reason', 'not_ended', 'transfers', 0);
  end if;

  if exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', true, 'already', true, 'decision', 'release', 'reason', 'ok', 'transfers', 0
    );
  end if;

  v_held := private.event_held_balance_pesewas(p_event_id);

  if v_event.payout_mode = 'split_next_day' then
    v_reason := 'split_disabled';
  elsif v_event.status = 'cancelled' then
    v_reason := 'cancelled';
  elsif exists (
    select 1
    from public.date_changes d
    join public.date_change_choices c on c.date_change_id = d.id
    where d.event_id = p_event_id
      and d.window_closes_at > pg_catalog.now()
      and c.status = 'pending'
  ) then
    v_reason := 'open_date_change_window';
  elsif v_event.ends_at is null or v_event.ends_at > pg_catalog.now() then
    v_reason := 'not_ended';
  elsif v_event.ends_at > pg_catalog.now() - interval '72 hours' then
    v_reason := 'too_soon';
  elsif exists (
    select 1
    from public.refunds r
    join public.orders o on o.id = r.order_id
    where o.event_id = p_event_id
      and r.status not in ('sent', 'succeeded', 'cancelled')
  ) then
    v_reason := 'open_refund';
  else
    select count(*)::int into v_tickets
    from public.tickets t
    join public.orders o on o.id = t.order_id
    where o.event_id = p_event_id and o.status = 'paid';

    select count(*)::int into v_scans
    from public.ticket_scans s
    join public.tickets t on t.id = s.ticket_id
    join public.orders o on o.id = t.order_id
    where o.event_id = p_event_id
      and o.status = 'paid'
      and s.admitted
      and s.counts_as_qr;

    if v_tickets = 0 or v_scans * 100 < v_tickets * c_qr_pct then
      v_reason := 'qr_share';
    else
      select * into v_verify
      from public.organizer_verifications
      where organizer_id = v_event.organizer_id;
      select display_name into v_org_name
      from public.organizers
      where id = v_event.organizer_id;
      select * into v_account
      from public.payout_accounts
      where organizer_id = v_event.organizer_id
      order by created_at desc
      limit 1;

      if v_verify.organizer_id is null or v_verify.ghana_card_verified_at is null then
        v_reason := 'no_ghana_card';
      elsif v_account.id is null or v_account.status is distinct from 'verified' then
        v_reason := 'account_pending';
      elsif v_verify.name_matches is distinct from true
         or v_verify.checked_by is null
         or pg_catalog.btrim(v_verify.checked_by) = '' then
        v_reason := 'name_mismatch';
      elsif v_account.last_changed_at > pg_catalog.now() - interval '24 hours'
         or (
           v_event.starts_at is not null
           and v_account.last_changed_at > v_event.starts_at - interval '72 hours'
         ) then
        v_reason := 'account_change_window';
      end if;
    end if;
  end if;

  if v_reason is not null then
    select coalesce(sum(o.ticket_pesewas), 0)::int into v_face
    from public.orders o
    where o.event_id = p_event_id and o.status = 'paid';
    perform private.note_payout_review(p_event_id, v_event.organizer_id, greatest(v_held, v_face));
    perform private.audit_log_insert_svc(
      null, 'system', 'payout.release', 'event',
      pg_catalog.jsonb_build_object('event_id', p_event_id, 'decision', 'review', 'reason', v_reason)
    );
    return pg_catalog.jsonb_build_object(
      'ok', true, 'decision', 'review', 'reason', v_reason, 'transfers', 0
    );
  end if;

  if v_held < c_carry then
    return pg_catalog.jsonb_build_object('ok', true, 'decision', 'carry', 'reason', 'carry', 'transfers', 0);
  end if;

  v_debt := greatest(private.organizer_debt_pesewas(v_event.organizer_id), 0);
  v_take := least(v_debt, v_held);
  v_net := v_held - v_take;

  if v_account.kind = 'bank' and v_net > 0 and v_net <= c_bank_min then
    perform private.note_payout_review(p_event_id, v_event.organizer_id, v_held);
    perform private.audit_log_insert_svc(
      null, 'system', 'payout.release', 'event',
      pg_catalog.jsonb_build_object('event_id', p_event_id, 'decision', 'review', 'reason', 'bank_minimum')
    );
    return pg_catalog.jsonb_build_object(
      'ok', true, 'decision', 'review', 'reason', 'bank_minimum', 'transfers', 0
    );
  end if;

  if v_net > 0 and v_net < c_carry then
    return pg_catalog.jsonb_build_object('ok', true, 'decision', 'carry', 'reason', 'carry', 'transfers', 0);
  end if;

  v_held_acct := private.ensure_ledger_account('organizer_held', v_event.organizer_id, p_event_id);
  v_paid_acct := private.ensure_ledger_account('payouts_paid');
  v_debt_acct := private.ensure_ledger_account('organizer_debt_receivable');
  v_lines := pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object(
      'account_id', v_held_acct, 'debit_pesewas', v_held, 'credit_pesewas', 0
    )
  );
  if v_take > 0 then
    v_lines := v_lines || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'account_id', v_debt_acct, 'debit_pesewas', 0, 'credit_pesewas', v_take
      )
    );
  end if;
  if v_net > 0 then
    v_lines := v_lines || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'account_id', v_paid_acct, 'debit_pesewas', 0, 'credit_pesewas', v_net
      )
    );
  end if;

  perform private.post_ledger_journal(
    'payout:' || p_event_id::text,
    'payout_released',
    v_event.organizer_id,
    p_event_id,
    null,
    null,
    v_lines
  );

  insert into public.payouts (organizer_id, event_id, status, amount_pesewas)
  values (v_event.organizer_id, p_event_id, 'released', v_net)
  on conflict (event_id) do update
    set status = 'released',
        amount_pesewas = excluded.amount_pesewas,
        organizer_id = excluded.organizer_id
  returning id into v_payout;

  if v_net > 0 then
    v_reference := 'po' || pg_catalog.replace(p_event_id::text, '-', '');
    insert into public.payout_transfers (
      payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind
    ) values (
      v_payout, v_event.organizer_id, v_reference, 'scheduled', v_net, v_account.recipient_code, v_account.kind
    );
    v_transfers := 1;
  end if;

  if v_take > 0 and private.organizer_debt_pesewas(v_event.organizer_id) <= 0 then
    delete from public.organizer_debts where organizer_id = v_event.organizer_id;
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.release', 'event',
    pg_catalog.jsonb_build_object(
      'event_id', p_event_id, 'decision', 'release', 'reason', 'ok', 'transfers', v_transfers, 'net_pesewas', v_net
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true, 'decision', 'release', 'reason', 'ok', 'transfers', v_transfers
  );
end;
$fn$;


create or replace function public.decide_limit_request(p_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_req public.limit_requests%rowtype;
  v_actor uuid;
  v_email text;
  v_graduated boolean;
  v_subject text;
  v_text text;
begin
  if not private.is_platform_admin() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  -- Password-only (aal1) and missing aal both stop here. No cap write, status change, audit, or email.
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'mfa_required');
  end if;

  select * into v_req
  from public.limit_requests
  where id = p_id and status = 'pending'
  for update;
  if v_req.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if p_approve and exists (
    select 1 from public.organizer_debts d where d.organizer_id = v_req.organizer_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'organizer_debt');
  end if;

  if p_approve and v_req.asked_pesewas <= private.effective_sales_cap(v_req.organizer_id, v_req.event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_a_raise');
  end if;

  if p_approve and v_req.asked_pesewas > 1000000 then
    if not exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
        and p.is_platform_owner
    ) then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'owner_only');
    end if;
  end if;

  v_graduated := private.organiser_graduated(v_req.organizer_id);
  if p_approve then
    if v_graduated then
      update public.events
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.event_id;
    else
      update public.organizers
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.organizer_id;
    end if;
  end if;

  select id into v_actor from public.profiles where user_id = (select auth.uid());
  update public.limit_requests
  set status = case when p_approve then 'approved' else 'declined' end,
      decided_by = v_actor,
      decided_at = pg_catalog.now()
  where id = v_req.id;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'limit_request.decide',
    'limit_request',
    pg_catalog.jsonb_build_object(
      'id', v_req.id,
      'approve', p_approve,
      'asked_pesewas', v_req.asked_pesewas,
      'event_id', v_req.event_id
    )
  );

  select u.email into v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = v_req.organizer_id;

  v_subject := case when p_approve
    then 'Your sales limit was raised'
    else 'Your sales limit request was declined' end;
  v_text := case when p_approve
    then 'Your request to raise the sales limit was approved. The new limit is on your organiser dashboard.'
    else 'Your request to raise the sales limit was declined. Sales stay at the current limit.' end;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'limit_decision',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', v_subject,
      'text', v_text
    )
  );

  return pg_catalog.jsonb_build_object('ok', true);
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
  where e.organizer_id = p_organizer_id;

  select coalesce(sum(e.credit_pesewas - e.debit_pesewas), 0)::int into v_paid_out
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where j.organizer_id = p_organizer_id
    and a.kind = 'payouts_paid';

  select coalesce(sum(private.event_held_balance_pesewas(p.event_id)), 0)::int into v_in_review
  from public.payouts p
  where p.organizer_id = p_organizer_id
    and p.status = 'in_review'
    and p.event_id is not null;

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
  v_face int;
  v_tickets int;
  v_paid_out int;
  v_in_review int := 0;
  v_recovered int := 0;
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

  select coalesce(sum(e.credit_pesewas - e.debit_pesewas), 0)::int into v_paid_out
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where j.event_id = p_event_id
    and a.kind = 'payouts_paid';

  select coalesce(sum(e.credit_pesewas), 0)::int into v_recovered
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where j.event_id = p_event_id
    and j.kind = 'payout_released'
    and a.kind = 'organizer_debt_receivable';

  if not exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    select coalesce(p.amount_pesewas, 0) into v_in_review
    from public.payouts p
    where p.event_id = p_event_id and p.status = 'in_review';
    if not found then
      v_in_review := 0;
    end if;
  end if;

  select * into v_recon from private.reconcile_event_money(p_event_id);

  return jsonb_build_object(
    'ok', true,
    'held_pesewas', v_held,
    'tickets_sold', v_tickets,
    'face_sold_pesewas', v_face,
    'reconcile_mismatch', v_recon.mismatch,
    'expected_held_pesewas', v_recon.expected_held_pesewas,
    'paid_out_pesewas', v_paid_out,
    'in_review_pesewas', v_in_review,
    'recovered_pesewas', v_recovered
  );
end;
$$;

revoke all on function private.payout_transfer_set_kind() from public, anon, authenticated;
revoke all on function private.refuse_limit_approval_while_debt() from public, anon, authenticated;
revoke all on function private.ledger_post_refund_recorded() from public, anon, authenticated;
revoke all on function public.record_transfer_fee(uuid) from public, anon, authenticated;
revoke all on function public.apply_transfer_result(text, text) from public, anon, authenticated;
revoke all on function public.mark_transfer_sent(text) from public, anon, authenticated;
revoke all on function public.prepare_transfer_chunks(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.claim_transfer_chunk(text) from public, anon, authenticated;
revoke all on function public.block_transfer(uuid) from public, anon, authenticated;
revoke all on function public.decide_transfer_approval(text, int, text, uuid) from public, anon, authenticated;
revoke all on function public.queue_transfer_approval_alert(text) from public, anon, authenticated;
revoke all on function public.record_post_release_refund(uuid, int, int) from public, anon, authenticated;
revoke all on function public.queue_daily_transfer_email(timestamptz) from public, anon, authenticated;
revoke all on function public.free_claim(uuid, uuid, int, text, text, text) from public, anon, authenticated;
revoke all on function public.release_event_payout(uuid) from public, anon, authenticated;
revoke all on function public.organizer_money_summary(uuid) from public, anon, authenticated;
revoke all on function public.organizer_event_money(uuid) from public, anon, authenticated;
revoke all on function public.decide_limit_request(uuid, boolean) from public, anon, authenticated;

grant execute on function public.record_transfer_fee(uuid) to service_role;
grant execute on function public.apply_transfer_result(text, text) to service_role;
grant execute on function public.mark_transfer_sent(text) to service_role;
grant execute on function public.prepare_transfer_chunks(uuid, jsonb) to service_role;
grant execute on function public.claim_transfer_chunk(text) to service_role;
grant execute on function public.block_transfer(uuid) to service_role;
grant execute on function public.decide_transfer_approval(text, int, text, uuid) to service_role;
grant execute on function public.queue_transfer_approval_alert(text) to service_role;
grant execute on function public.record_post_release_refund(uuid, int, int) to service_role;
grant execute on function public.queue_daily_transfer_email(timestamptz) to service_role;
grant execute on function public.free_claim(uuid, uuid, int, text, text, text) to service_role;
grant execute on function public.release_event_payout(uuid) to service_role;
grant execute on function public.organizer_money_summary(uuid) to authenticated, service_role;
grant execute on function public.organizer_event_money(uuid) to authenticated, service_role;
grant execute on function public.decide_limit_request(uuid, boolean) to authenticated, service_role;
