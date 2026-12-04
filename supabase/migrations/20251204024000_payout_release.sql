create or replace function public.cancel_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_order public.orders%rowtype;
  v_profile uuid;
  v_payment uuid;
  v_refund uuid;
  v_count int := 0;
  v_total int := 0;
  v_amount int;
  v_steps int;
  v_email text;
  v_buyer_text text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1
    from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if v_event.status = 'cancelled' then
    select count(*)::int, coalesce(sum(amount_pesewas), 0)::int
      into v_count, v_total
    from public.refunds r
    join public.orders o on o.id = r.order_id
    where o.event_id = p_event_id and r.reason = 'event_cancelled';
    return pg_catalog.jsonb_build_object(
      'ok', true, 'already', true, 'error', 'already_cancelled',
      'orders_refunded', v_count, 'refund_total_pesewas', v_total
    );
  end if;

  if exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_paid_out');
  end if;

  if v_event.status = 'ended' or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ended');
  end if;

  delete from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.code_hash is null
    and t.created_at > pg_catalog.now() - interval '10 minutes';
  get diagnostics v_steps = row_count;
  if v_steps = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
  end if;

  update public.events
  set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = v_profile
  where id = p_event_id;

  for v_order in
    select * from public.orders
    where event_id = p_event_id and status in ('paid', 'partly_refunded')
    order by created_at
  loop
    if coalesce(v_order.ticket_pesewas, 0) > 0 then
      select id into v_payment
      from public.payments
      where order_id = v_order.id and status = 'verified'
      order by created_at desc
      limit 1;
      if v_payment is not null then
        if not exists (select 1 from public.tickets t where t.order_id = v_order.id) then
          v_amount := v_order.ticket_pesewas;
        else
          select coalesce(sum(s.share), 0)::int into v_amount
          from private.ticket_shares(v_order.id) s
          where s.voided_at is null
            and not exists (select 1 from public.refund_items ri where ri.ticket_id = s.ticket_id);
        end if;
        if coalesce(v_amount, 0) > 0 then
          insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
          values (v_order.id, v_payment, v_amount, false, 'event_cancelled', 'recorded')
          returning id into v_refund;
          update public.refunds
          set refund_reference = 'rf-' || id::text, updated_at = pg_catalog.now()
          where id = v_refund;
          insert into public.refund_items (refund_id, ticket_id, amount_pesewas)
          select v_refund, s.ticket_id, s.share
          from private.ticket_shares(v_order.id) s
          where s.voided_at is null
            and not exists (select 1 from public.refund_items ri where ri.ticket_id = s.ticket_id);
          update public.orders set status = 'refunded', outcome = 'event_cancelled' where id = v_order.id;
          v_count := v_count + 1;
          v_total := v_total + v_amount;
          v_buyer_text :=
            'This event was cancelled. Your ticket price is going back to the Mobile Money wallet you paid with, within 14 working days. Fees are non-refundable.';
          insert into public.outbox_messages (channel, template_id, payload)
          values (
            'email',
            'event_cancelled_refund',
            pg_catalog.jsonb_build_object(
              'to', coalesce(v_order.buyer_email, ''),
              'subject', 'Your event was cancelled',
              'text', v_buyer_text,
              'order_id', v_order.id
            )
          );
          insert into public.outbox_messages (channel, template_id, payload)
          values (
            'whatsapp',
            'event_cancelled_whatsapp',
            pg_catalog.jsonb_build_object(
              'to', '',
              'text', v_buyer_text,
              'order_id', v_order.id
            )
          );
        end if;
      end if;
    end if;
  end loop;

  update public.tickets t
  set voided_at = pg_catalog.now(), revocation = t.revocation + 1
  from public.orders o
  where t.order_id = o.id and o.event_id = p_event_id and t.voided_at is null;

  update public.date_change_choices c
  set status = 'refunded', decided_at = pg_catalog.now()
  from public.tickets t
  join public.orders o on o.id = t.order_id
  where c.ticket_id = t.id
    and o.event_id = p_event_id
    and c.status = 'pending';

  update public.date_changes
  set window_closes_at = pg_catalog.now()
  where event_id = p_event_id and window_closes_at > pg_catalog.now();

  update public.ticket_holds
  set status = 'released'
  where event_id = p_event_id and status = 'active';

  update public.orders
  set status = 'cancelled'
  where event_id = p_event_id and status in ('held', 'pending_payment');

  select u.email into v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = v_event.organizer_id;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'event_cancelled_organiser',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'You cancelled an event',
      'text', format('Refunds started for %s orders. Ticket-price total %s pesewas. Fees stay with My Ticket.', v_count, v_total),
      'event_id', p_event_id,
      'orders_refunded', v_count,
      'refund_total_pesewas', v_total
    )
  );

  perform private.audit_log_insert_svc(
    v_profile, 'user', 'cancel_event', 'event',
    pg_catalog.jsonb_build_object('event_id', p_event_id, 'orders_refunded', v_count, 'refund_total_pesewas', v_total)
  );

  return pg_catalog.jsonb_build_object(
    'ok', true, 'already', false, 'orders_refunded', v_count, 'refund_total_pesewas', v_total
  );
end;
$fn$;

create or replace function public.cancel_event(p_event_id uuid, p_confirm text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_token public.stepup_tokens%rowtype;
  v_other public.stepup_tokens%rowtype;
  v_try text;
  v_result jsonb;
begin
  if p_confirm is distinct from 'CANCEL' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'confirm_required');
  end if;

  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1 from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_event.status = 'cancelled' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_cancelled');
  end if;

  select * into v_token
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = 'cancel_event'
    and t.event_id = p_event_id
    and t.consumed_at is null
    and t.code_hash is not null
  order by t.created_at desc
  limit 1;

  if v_token.id is not null and v_token.attempts >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  if v_token.id is not null then
    v_try := pg_catalog.encode(
      extensions.digest(pg_catalog.convert_to(v_token.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
      'hex'
    );
  end if;

  if v_token.id is null or v_try is distinct from v_token.code_hash then
    for v_other in
      select * from public.stepup_tokens t
      where t.profile_id = v_profile
        and t.action = 'cancel_event'
        and t.consumed_at is null
        and t.code_hash is not null
        and t.event_id is distinct from p_event_id
    loop
      v_try := pg_catalog.encode(
        extensions.digest(pg_catalog.convert_to(v_other.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
        'hex'
      );
      if v_try = v_other.code_hash then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_event');
      end if;
    end loop;
    if v_token.id is not null then
      update public.stepup_tokens
      set attempts = attempts + 1
      where id = v_token.id;
      if v_token.attempts + 1 >= 3 then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_attempts');
      end if;
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_code');
  end if;

  if v_token.expires_at is not null and v_token.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'code_expired');
  end if;

  if exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_paid_out');
  end if;
  if v_event.status = 'ended' or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ended');
  end if;

  update public.stepup_tokens set consumed_at = pg_catalog.now() where id = v_token.id;
  insert into public.stepup_tokens (profile_id) values (v_profile);
  v_result := public.cancel_event(p_event_id);
  return v_result;
end;
$fn$;
-- Slice 013 payout release. New migration only. clean_event_block is unchanged.
-- BANK_PAYOUT_MIN_PESEWAS = 100000 (GH¢1,000 exactly is not a bank transfer).
-- PAYOUT_QR_MIN_PERCENT = 30. Amounts under 1000 pesewas carry. Safety stop is 200000 pesewas.

alter table public.payout_accounts
  add column if not exists last_changed_at timestamptz;

update public.payout_accounts
set last_changed_at = created_at
where last_changed_at is null;

alter table public.payout_accounts
  alter column last_changed_at set default pg_catalog.now();

alter table public.payout_accounts
  alter column last_changed_at set not null;

create or replace function private.payout_account_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if tg_op = 'INSERT' then
    new.last_changed_at := coalesce(new.created_at, pg_catalog.now());
    return new;
  end if;
  if new.account_number is distinct from old.account_number
     or new.bank_code is distinct from old.bank_code
     or new.network is distinct from old.network
     or new.account_name is distinct from old.account_name
     or new.recipient_code is distinct from old.recipient_code then
    new.last_changed_at := pg_catalog.now();
  end if;
  return new;
end;
$fn$;

drop trigger if exists payout_accounts_touch on public.payout_accounts;
create trigger payout_accounts_touch
  before insert or update on public.payout_accounts
  for each row execute function private.payout_account_touch();

alter table public.organizer_verifications
  add column if not exists name_matches boolean,
  add column if not exists checked_by text;

alter table public.payouts
  add column if not exists event_id uuid references public.events (id),
  add column if not exists status text,
  add column if not exists amount_pesewas int;

create unique index if not exists payouts_event_id_key on public.payouts (event_id);

alter table public.payout_transfers
  add column if not exists reference text,
  add column if not exists status text,
  add column if not exists amount_pesewas int,
  add column if not exists recipient_code text;

create unique index if not exists payout_transfers_reference_key
  on public.payout_transfers (reference) where reference is not null;

create or replace function private.organizer_debt_pesewas(p_organizer_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(e.debit_pesewas - e.credit_pesewas), 0)::int
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where a.kind = 'organizer_debt_receivable'
    and j.organizer_id = p_organizer_id;
$$;

create or replace function private.note_payout_review(p_event_id uuid, p_organizer_id uuid, p_amount int)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.payouts (organizer_id, event_id, status, amount_pesewas)
  values (p_organizer_id, p_event_id, 'in_review', p_amount)
  on conflict (event_id) do update
    set status = 'in_review',
        amount_pesewas = excluded.amount_pesewas,
        organizer_id = excluded.organizer_id;
end;
$fn$;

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

  if v_account.kind = 'bank' and v_net <= c_bank_min then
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
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rejected', 'status', 400);
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.transfer_approved', p_reference,
    pg_catalog.jsonb_build_object('reference', p_reference, 'amount_pesewas', p_amount)
  );

  return pg_catalog.jsonb_build_object('ok', true, 'reason', 'approved', 'status', 200);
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

  v_open := greatest(private.organizer_debt_pesewas(v_order.organizer_id), 0);
  v_room := greatest(c_safety - v_open, 0);
  v_refunded := least(greatest(p_amount, 0), v_room, greatest(coalesce(p_paystack_balance, 0), 0));
  v_waiting := greatest(p_amount, 0) - v_refunded;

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
        'account_id', v_recv, 'debit_pesewas', greatest(p_amount, 0), 'credit_pesewas', 0
      ),
      pg_catalog.jsonb_build_object(
        'account_id', v_payable, 'debit_pesewas', 0, 'credit_pesewas', greatest(p_amount, 0)
      )
    )
  );

  insert into public.organizer_debts (organizer_id)
  select v_order.organizer_id
  where not exists (
    select 1 from public.organizer_debts d where d.organizer_id = v_order.organizer_id
  );

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.debt_opened', 'order',
    pg_catalog.jsonb_build_object(
      'order_id', p_order_id, 'debt_pesewas', greatest(p_amount, 0), 'refunded_pesewas', v_refunded
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'refunded_pesewas', v_refunded,
    'waiting_pesewas', v_waiting,
    'debt_pesewas', greatest(p_amount, 0),
    'buyer_state', case when v_waiting > 0 then 'in_progress' else 'refunded' end
  );
end;
$fn$;

create or replace function public.queue_daily_transfer_email()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text;
  v_transfers jsonb;
begin
  if exists (
    select 1 from public.outbox_messages
    where channel = 'email'
      and template_id = 'daily_transfer_list'
      and created_at >= pg_catalog.date_trunc('day', pg_catalog.now())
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
  where t.created_at >= pg_catalog.date_trunc('day', pg_catalog.now());

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'daily_transfer_list',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'Transfers today',
      'text', 'Daily list of payout transfers.',
      'transfers', v_transfers
    )
  );
  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end;
$fn$;

create or replace function public.create_hold(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_idempotency_key text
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
    return private.create_hold(p_event_id, p_tier_id, p_quantity, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

-- A released payout is no longer held, so it is not a mismatch.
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
    select coalesce(sum(e.debit_pesewas), 0)::int as released
    from public.ledger_entries e
    join public.ledger_journals j on j.id = e.journal_id
    join public.ledger_accounts a on a.id = e.account_id
    where j.event_id = p_event_id
      and j.kind = 'payout_released'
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

  select coalesce(sum(e.credit_pesewas), 0)::int into v_paid_out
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
  v_sold int;
  v_face int;
  v_tickets int;
  v_paid_out int;
  v_in_review int := 0;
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

  select coalesce(sum(e.credit_pesewas), 0)::int into v_paid_out
  from public.ledger_entries e
  join public.ledger_journals j on j.id = e.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where j.event_id = p_event_id
    and a.kind = 'payouts_paid';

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
    'in_review_pesewas', v_in_review
  );
end;
$$;

revoke all on function private.organizer_debt_pesewas(uuid) from public, anon, authenticated;
revoke all on function private.note_payout_review(uuid, uuid, int) from public, anon, authenticated;
revoke all on function private.payout_account_touch() from public, anon, authenticated;
revoke all on function public.release_event_payout(uuid) from public, anon, authenticated;
revoke all on function public.release_due_payouts() from public, anon, authenticated;
revoke all on function public.decide_transfer_approval(text, int, text, uuid) from public, anon, authenticated;
revoke all on function public.record_post_release_refund(uuid, int, int) from public, anon, authenticated;
revoke all on function public.queue_daily_transfer_email() from public, anon, authenticated;

grant execute on function public.release_event_payout(uuid) to service_role;
grant execute on function public.release_due_payouts() to service_role;
grant execute on function public.decide_transfer_approval(text, int, text, uuid) to service_role;
grant execute on function public.record_post_release_refund(uuid, int, int) to service_role;
grant execute on function public.queue_daily_transfer_email() to service_role;
