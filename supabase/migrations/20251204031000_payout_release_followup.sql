-- Slice 013 follow-up. New migration only. clean_event_block is unchanged.
-- Transfer fee is GH¢1 (100) for MoMo and GH¢8 (800) for bank, paid by My Ticket.

alter type public.ledger_account_kind add value if not exists 'transfer_fee_expense';

alter table public.payout_transfers
  add column if not exists attempt_no int not null default 1;

create or replace function private.refuse_open_debt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if tg_table_name = 'payout_accounts' and tg_op = 'UPDATE' then
    if new.account_number is not distinct from old.account_number
       and new.bank_code is not distinct from old.bank_code
       and new.network is not distinct from old.network
       and new.account_name is not distinct from old.account_name
       and new.recipient_code is not distinct from old.recipient_code then
      return new;
    end if;
  end if;
  if exists (
    select 1 from public.organizer_debts d where d.organizer_id = new.organizer_id
  ) then
    raise exception 'organizer_debt' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;

drop trigger if exists events_refuse_open_debt on public.events;
create trigger events_refuse_open_debt
  before insert on public.events
  for each row execute function private.refuse_open_debt();

drop trigger if exists payout_accounts_refuse_open_debt on public.payout_accounts;
create trigger payout_accounts_refuse_open_debt
  before insert or update on public.payout_accounts
  for each row execute function private.refuse_open_debt();

drop trigger if exists limit_requests_refuse_open_debt on public.limit_requests;
create trigger limit_requests_refuse_open_debt
  before insert on public.limit_requests
  for each row execute function private.refuse_open_debt();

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
  select a.kind into v_kind
  from public.payout_accounts a
  where a.organizer_id = v_transfer.organizer_id
  order by a.created_at desc
  limit 1;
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

create or replace function private.return_transfer_to_held(p_transfer public.payout_transfers)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event uuid;
  v_held uuid;
  v_paid uuid;
begin
  select p.event_id into v_event from public.payouts p where p.id = p_transfer.payout_id;
  if v_event is null or p_transfer.amount_pesewas is null or p_transfer.amount_pesewas <= 0 then
    return;
  end if;
  v_held := private.ensure_ledger_account('organizer_held', p_transfer.organizer_id, v_event);
  v_paid := private.ensure_ledger_account('payouts_paid');
  perform private.post_ledger_journal(
    'return-' || p_transfer.reference,
    'payout_returned',
    p_transfer.organizer_id,
    v_event,
    null,
    null,
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'account_id', v_paid, 'debit_pesewas', p_transfer.amount_pesewas, 'credit_pesewas', 0
      ),
      pg_catalog.jsonb_build_object(
        'account_id', v_held, 'debit_pesewas', 0, 'credit_pesewas', p_transfer.amount_pesewas
      )
    )
  );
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

  update public.payout_transfers set status = p_outcome where id = v_row.id;
  if v_row.status in ('sending', 'sent') then
    perform private.return_transfer_to_held(v_row);
  end if;

  if v_row.attempt_no >= 2 then
    update public.payouts set status = 'in_review', amount_pesewas = v_row.amount_pesewas
    where id = v_row.payout_id;
    return pg_catalog.jsonb_build_object('ok', true, 'retry', false, 'review', true);
  end if;

  v_next := 'po' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.payout_transfers (
    payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, attempt_no
  ) values (
    v_row.payout_id, v_row.organizer_id, v_next, 'scheduled',
    v_row.amount_pesewas, v_row.recipient_code, 2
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
    if v_event is not null then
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

create or replace function public.claim_scheduled_transfers()
returns table (
  id uuid,
  reference text,
  amount_pesewas int,
  recipient_code text,
  organizer_id uuid,
  payout_id uuid,
  attempt_no int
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
  set status = 'sending'
  from picked
  where u.id = picked.id
  returning u.id, u.reference, u.amount_pesewas, u.recipient_code, u.organizer_id, u.payout_id, u.attempt_no;
end;
$fn$;

create or replace function public.transfer_sent_totals()
returns table (hour_pesewas int, day_pesewas int)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(sum(amount_pesewas) filter (
      where status in ('sending', 'sent') and created_at >= pg_catalog.now() - interval '1 hour'
    ), 0)::int,
    coalesce(sum(amount_pesewas) filter (
      where status in ('sending', 'sent') and created_at >= pg_catalog.now() - interval '1 day'
    ), 0)::int
  from public.payout_transfers;
$$;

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
        payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, attempt_no
      ) values (
        v_row.payout_id, v_row.organizer_id, v_reference, 'sending',
        v_amount, v_row.recipient_code, v_row.attempt_no
      );
    end if;
    v_index := v_index + 1;
  end loop;
  return pg_catalog.jsonb_build_object('ok', true, 'chunks', v_index);
end;
$fn$;

create or replace function public.block_transfer(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payout_transfers set status = 'blocked' where id = p_id;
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
  where reference = p_reference;

  if v_row.id is null
     or v_row.status is distinct from 'scheduled'
     or v_row.amount_pesewas is distinct from p_amount
     or v_row.recipient_code is distinct from p_recipient
     or v_row.organizer_id is distinct from p_organizer_id then
    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'email',
      'transfer_approval_rejected',
      pg_catalog.jsonb_build_object(
        'subject', 'Transfer approval rejected',
        'text', 'A transfer approval did not match a scheduled payout. Nothing was paid.',
        'reference', p_reference
      )
    );
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rejected', 'status', 400);
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.transfer_approved', p_reference,
    pg_catalog.jsonb_build_object('reference', p_reference, 'amount_pesewas', p_amount)
  );

  return pg_catalog.jsonb_build_object('ok', true, 'reason', 'approved', 'status', 200);
end;
$fn$;

-- A returned payout is held again, so it is not a mismatch. The fee never touches held.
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
    where event_id = p_event_id and status in ('paid', 'partly_refunded', 'refunded')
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
  ),
  payouts as (
    select coalesce(sum(e.debit_pesewas - e.credit_pesewas), 0)::int as released
    from public.ledger_entries e
    join public.ledger_journals j on j.id = e.journal_id
    join public.ledger_accounts a on a.id = e.account_id
    where j.event_id = p_event_id
      and j.kind in ('payout_released', 'payout_returned')
      and a.kind = 'organizer_held'
  )
  select
    private.event_held_balance_pesewas(p_event_id) as ledger_held_pesewas,
    (select face from paid) - (select held_refunds from refunds) - (select released from payouts) as expected_held_pesewas,
    (select face from paid) as orders_face_paid_pesewas,
    (select held_refunds from refunds) as refunds_from_held_pesewas,
    private.event_held_balance_pesewas(p_event_id)
      <> ((select face from paid) - (select held_refunds from refunds) - (select released from payouts)) as mismatch;
$$;

revoke all on function private.refuse_open_debt() from public, anon, authenticated;
revoke all on function private.return_transfer_to_held(public.payout_transfers) from public, anon, authenticated;
revoke all on function public.record_transfer_fee(uuid) from public, anon, authenticated;
revoke all on function public.apply_transfer_result(text, text) from public, anon, authenticated;
revoke all on function public.mark_transfer_sent(text) from public, anon, authenticated;
revoke all on function public.claim_scheduled_transfers() from public, anon, authenticated;
revoke all on function public.transfer_sent_totals() from public, anon, authenticated;
revoke all on function public.prepare_transfer_chunks(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.block_transfer(uuid) from public, anon, authenticated;

grant execute on function public.record_transfer_fee(uuid) to service_role;
grant execute on function public.apply_transfer_result(text, text) to service_role;
grant execute on function public.mark_transfer_sent(text) to service_role;
grant execute on function public.claim_scheduled_transfers() to service_role;
grant execute on function public.transfer_sent_totals() to service_role;
grant execute on function public.prepare_transfer_chunks(uuid, jsonb) to service_role;
grant execute on function public.block_transfer(uuid) to service_role;
grant execute on function public.decide_transfer_approval(text, int, text, uuid) to service_role;

-- A bank payout whose net is zero has paid the open debt. Record that recovery.
-- Owner review stays for a bank net from 1 through GH¢1,000.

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
         or pg_catalog.btrim(coalesce(v_account.account_name, ''))
            is distinct from pg_catalog.btrim(coalesce(v_org_name, '')) then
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
      payout_id, organizer_id, reference, status, amount_pesewas, recipient_code
    ) values (
      v_payout, v_event.organizer_id, v_reference, 'scheduled', v_net, v_account.recipient_code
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

create or replace function public.release_due_payouts()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event uuid;
  v_count int := 0;
begin
  for v_event in
    select e.id
    from public.events e
    where e.ends_at is not null
      and e.ends_at <= pg_catalog.now() - interval '72 hours'
      and e.status is distinct from 'cancelled'
      and not exists (
        select 1 from public.ledger_journals j
        where j.event_id = e.id and j.kind = 'payout_released'
      )
  loop
    perform public.release_event_payout(v_event);
    v_count := v_count + 1;
  end loop;
  return pg_catalog.jsonb_build_object('ok', true, 'checked', v_count);
end;
$fn$;
