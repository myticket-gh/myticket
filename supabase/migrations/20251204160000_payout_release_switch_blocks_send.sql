-- 014b review: the release switch blocks every new send, including scheduled rows and attempt-2 retries.
-- A missing controls row is paused. Rows already 'sending' still finish.
-- Do not edit earlier migrations. This file replaces the live bodies.

create or replace function public.payout_release_gate()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'paused', coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true),
    'release_enabled', coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
  );
$$;

create or replace function public.admin_payout_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_sent int;
  v_transfers jsonb;
  v_review jsonb;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;

  select coalesce(sum(t.amount_pesewas), 0)::int into v_sent
  from public.payout_transfers t
  where t.status in ('sending', 'sent')
    and (t.created_at at time zone 'Africa/Accra')::date
      = (pg_catalog.now() at time zone 'Africa/Accra')::date;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(s)), '[]'::jsonb) into v_transfers
  from (
    select t.reference, t.status, t.amount_pesewas, o.display_name as organizer
    from public.payout_transfers t
    join public.organizers o on o.id = t.organizer_id
    order by t.created_at desc
    limit 50
  ) s;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(s)), '[]'::jsonb) into v_review
  from (
    select p.event_id, p.amount_pesewas, o.display_name as organizer
    from public.payouts p
    join public.organizers o on o.id = p.organizer_id
    where p.status = 'in_review'
    order by p.created_at desc
    limit 50
  ) s;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'paused', coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true),
    'release_enabled', coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false),
    'sent_today_pesewas', v_sent,
    'transfers', v_transfers,
    'in_review', v_review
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
  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
     or not coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false) then
    return pg_catalog.jsonb_build_object('ok', true, 'checked', 0);
  end if;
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

  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true) then
    return pg_catalog.jsonb_build_object('ok', true, 'decision', 'hold', 'reason', 'payouts_paused', 'transfers', 0);
  end if;
  if not coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false) then
    return pg_catalog.jsonb_build_object('ok', true, 'decision', 'hold', 'reason', 'release_switch_off', 'transfers', 0);
  end if;
  if exists (
    select 1 from public.payout_freezes f
    where f.organizer_id = v_event.organizer_id
      and f.lifted_at is null
      and (f.event_id is null or f.event_id = p_event_id)
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'decision', 'hold', 'reason', 'payouts_frozen', 'transfers', 0);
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
  v_text text;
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

  v_text := 'Daily list of payout transfers.';
  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true) then
    v_text := 'Payouts are paused - nothing on this list will be sent' || chr(10) || chr(10) || v_text;
  end if;

  begin
    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'daily_transfer_list',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_email, ''),
        'subject', 'Transfers today',
        'text', v_text,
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


create or replace function public.claim_scheduled_transfers()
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
  -- Lock the switch and pause row before any transfer row, so a pause cannot land between the read and the update.
  perform 1
  from public.payout_release_controls c
  where c.id = 1
  for update;

  return query
  with picked as (
    select t.id
    from public.payout_transfers t
    left join public.payouts p on p.id = t.payout_id
    where t.status = 'scheduled'
      and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
      and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
      and not exists (
        select 1 from public.payout_freezes f
        where f.lifted_at is null
          and f.organizer_id = t.organizer_id
          and (f.event_id is null or f.event_id = p.event_id)
      )
    order by t.created_at
    for update of t
  )
  update public.payout_transfers u
  set status = 'sending', sending_since = pg_catalog.now()
  from picked
  where u.id = picked.id
    and u.status = 'scheduled'
    and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
    and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
    and not exists (
      select 1
      from public.payout_freezes f
      left join public.payouts p on p.id = u.payout_id
      where f.lifted_at is null
        and f.organizer_id = u.organizer_id
        and (f.event_id is null or f.event_id = p.event_id)
    )
  returning u.id, u.reference, u.amount_pesewas, u.recipient_code, u.organizer_id, u.payout_id, u.attempt_no, u.recipient_kind;
end;
$fn$;

create or replace function public.claim_transfer_chunk(p_reference text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  perform 1
  from public.payout_release_controls c
  where c.id = 1
  for update;

  update public.payout_transfers t
  set status = 'sending', sending_since = pg_catalog.now()
  where t.reference = p_reference
    and t.status = 'scheduled'
    and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
    and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
    and not exists (
      select 1
      from public.payout_freezes f
      left join public.payouts p on p.id = t.payout_id
      where f.lifted_at is null
        and f.organizer_id = t.organizer_id
        and (f.event_id is null or f.event_id = p.event_id)
    )
  returning t.id into v_id;
  return v_id is not null;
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
  v_event uuid;
  v_paused boolean;
  v_enabled boolean;
  v_frozen boolean;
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

  select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
  v_paused := coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true);
  v_enabled := coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false);
  v_frozen := exists (
    select 1 from public.payout_freezes f
    where f.lifted_at is null
      and f.organizer_id = v_row.organizer_id
      and (f.event_id is null or f.event_id = v_event)
  );
  -- A row already 'sending' is approved. A scheduled row is not, and this path sends no rejection email.
  if v_row.status = 'scheduled' and (v_paused or not v_enabled or v_frozen) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', case
        when v_paused then 'payouts_paused'
        when not v_enabled then 'release_switch_off'
        else 'payouts_frozen'
      end,
      'status', 400
    );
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

create or replace function public.note_manual_payout_release(p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;
  perform private.audit_log_insert_svc(
    v_actor, 'user', 'payout.release_hold', 'payout',
    pg_catalog.jsonb_build_object('reason', pg_catalog.btrim(p_reason))
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function public.note_manual_payout_release(text) from public, anon, authenticated, service_role;
revoke all on function public.claim_transfer_chunk(text) from public, anon, authenticated;
revoke all on function public.claim_scheduled_transfers() from public, anon, authenticated;

grant execute on function public.note_manual_payout_release(text) to authenticated;
grant execute on function public.claim_transfer_chunk(text) to service_role;
grant execute on function public.claim_scheduled_transfers() to service_role;
