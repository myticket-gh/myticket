-- 014b admin money tools. New migration only.
-- Pause and freeze stop release, claim, and a scheduled approval.
-- They do not change apply_transfer_result, refunds, or ticket sales.

create table public.payout_release_controls (
  id int primary key,
  release_enabled boolean not null default false,
  paused boolean not null default false,
  pause_reason text,
  paused_by uuid,
  paused_at timestamptz,
  release_reason text,
  release_updated_by uuid,
  release_updated_at timestamptz,
  constraint payout_release_controls_singleton check (id = 1),
  constraint payout_release_controls_pause_reason check (
    not paused or (pause_reason is not null and length(btrim(pause_reason)) > 0)
  )
);

insert into public.payout_release_controls (id, release_enabled, paused)
values (1, false, false);

create table public.payout_freezes (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id),
  event_id uuid references public.events (id),
  reason text not null,
  frozen_by uuid not null references public.profiles (id),
  frozen_at timestamptz not null default pg_catalog.now(),
  lifted_at timestamptz,
  lifted_by uuid,
  lift_reason text,
  constraint payout_freezes_reason check (length(btrim(reason)) > 0),
  constraint payout_freezes_lift check (
    (lifted_at is null and lifted_by is null and lift_reason is null)
    or (
      lifted_at is not null
      and lifted_by is not null
      and lift_reason is not null
      and length(btrim(lift_reason)) > 0
    )
  )
);

create unique index payout_freezes_one_organiser
  on public.payout_freezes (organizer_id)
  where event_id is null and lifted_at is null;

create unique index payout_freezes_one_event
  on public.payout_freezes (event_id)
  where event_id is not null and lifted_at is null;

alter table public.payout_release_controls enable row level security;
alter table public.payout_freezes enable row level security;
revoke all on table public.payout_release_controls from public, anon, authenticated, service_role;
revoke all on table public.payout_freezes from public, anon, authenticated, service_role;

create function private.owner_payout_actor()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid;
begin
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'mfa_required');
  end if;
  select p.id into v_actor
  from public.profiles p
  where p.user_id = (select auth.uid())
    and p.is_platform_owner;
  if v_actor is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'actor_id', v_actor);
end;
$fn$;

revoke all on function private.owner_payout_actor() from public, anon, authenticated, service_role;

create function public.payout_release_gate()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'paused', coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false),
    'release_enabled', coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
  );
$$;

create function public.set_payout_release_enabled(p_enabled boolean, p_reason text)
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
  insert into public.payout_release_controls (
    id, release_enabled, paused, release_reason, release_updated_by, release_updated_at
  ) values (
    1, p_enabled, false, p_reason, v_actor, pg_catalog.now()
  )
  on conflict (id) do update
    set release_enabled = excluded.release_enabled,
        release_reason = excluded.release_reason,
        release_updated_by = excluded.release_updated_by,
        release_updated_at = excluded.release_updated_at;
  perform private.audit_log_insert_svc(
    v_actor, 'user', 'payout.release_switch', 'payout_release_controls',
    pg_catalog.jsonb_build_object('reason', p_reason, 'release_enabled', p_enabled)
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create function public.set_global_payout_pause(p_paused boolean, p_reason text)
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
  insert into public.payout_release_controls (
    id, release_enabled, paused, pause_reason, paused_by, paused_at
  ) values (
    1,
    false,
    p_paused,
    case when p_paused then p_reason else null end,
    case when p_paused then v_actor else null end,
    case when p_paused then pg_catalog.now() else null end
  )
  on conflict (id) do update
    set paused = excluded.paused,
        pause_reason = excluded.pause_reason,
        paused_by = excluded.paused_by,
        paused_at = excluded.paused_at;
  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    case when p_paused then 'payout.pause' else 'payout.unpause' end,
    'payout_release_controls',
    pg_catalog.jsonb_build_object('reason', p_reason, 'paused', p_paused)
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create function public.freeze_payouts(p_organizer_id uuid, p_event_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_id uuid;
  v_name text;
  v_email text;
  v_target text;
  v_text text;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  if p_event_id is not null and not exists (
    select 1 from public.events e
    where e.id = p_event_id and e.organizer_id = p_organizer_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (
    select 1 from public.payout_freezes f
    where f.organizer_id = p_organizer_id
      and f.lifted_at is null
      and f.event_id is not distinct from p_event_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_frozen');
  end if;

  v_actor := (v_gate ->> 'actor_id')::uuid;
  insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by)
  values (p_organizer_id, p_event_id, p_reason, v_actor)
  returning id into v_id;

  select o.display_name, u.email into v_name, v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = p_organizer_id;

  if p_event_id is null then
    v_target := v_name;
  else
    select e.title into v_target from public.events e where e.id = p_event_id;
  end if;

  v_text :=
    'Hi ' || coalesce(v_name, '') || ',' || chr(10) || chr(10) ||
    'We''ve paused payouts for ' || coalesce(v_target, '') || ' while we look into something.' || chr(10) || chr(10) ||
    'Reason: ' || p_reason || chr(10) || chr(10) ||
    'Any payout that''s already on its way to you will still arrive. Payouts that haven''t been sent yet are on hold until this is sorted.' || chr(10) || chr(10) ||
    'Just reply to this email and we''ll work it out with you. We''ll let you know as soon as payouts are back on.' || chr(10) || chr(10) ||
    'The My Ticket team';

  insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
  values (
    'email',
    'payout_freeze',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'Payouts paused on your My Ticket account',
      'text', v_text
    ),
    'payout-freeze:' || v_id::text
  );

  perform private.audit_log_insert_svc(
    v_actor, 'user', 'payout.freeze', 'payout_freeze',
    pg_catalog.jsonb_build_object(
      'reason', p_reason,
      'organizer_id', p_organizer_id,
      'event_id', p_event_id
    )
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create function public.unfreeze_payouts(p_organizer_id uuid, p_event_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_id uuid;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;
  update public.payout_freezes
  set lifted_at = pg_catalog.now(),
      lifted_by = v_actor,
      lift_reason = p_reason
  where organizer_id = p_organizer_id
    and lifted_at is null
    and event_id is not distinct from p_event_id
  returning id into v_id;
  if v_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_frozen');
  end if;
  perform private.audit_log_insert_svc(
    v_actor, 'user', 'payout.unfreeze', 'payout_freeze',
    pg_catalog.jsonb_build_object(
      'reason', p_reason,
      'organizer_id', p_organizer_id,
      'event_id', p_event_id
    )
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create function public.admin_payout_snapshot()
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
    'paused', coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false),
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
  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false)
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

  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false) then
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
  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false) then
    return;
  end if;
  return query
  with picked as (
    select t.id
    from public.payout_transfers t
    left join public.payouts p on p.id = t.payout_id
    where t.status = 'scheduled'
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
  returning u.id, u.reference, u.amount_pesewas, u.recipient_code, u.organizer_id, u.payout_id, u.attempt_no, u.recipient_kind;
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
  v_paused := coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false);
  v_frozen := exists (
    select 1 from public.payout_freezes f
    where f.lifted_at is null
      and f.organizer_id = v_row.organizer_id
      and (f.event_id is null or f.event_id = v_event)
  );
  if v_row.status = 'scheduled' and (v_paused or v_frozen) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', case when v_paused then 'payouts_paused' else 'payouts_frozen' end,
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
  if coalesce((select c.paused from public.payout_release_controls c where c.id = 1), false) then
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

revoke all on function public.payout_release_gate() from public, anon, authenticated;
revoke all on function public.set_payout_release_enabled(boolean, text) from public, anon, authenticated, service_role;
revoke all on function public.set_global_payout_pause(boolean, text) from public, anon, authenticated, service_role;
revoke all on function public.freeze_payouts(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.unfreeze_payouts(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_payout_snapshot() from public, anon, authenticated, service_role;

grant execute on function public.payout_release_gate() to service_role;
grant execute on function public.set_payout_release_enabled(boolean, text) to authenticated;
grant execute on function public.set_global_payout_pause(boolean, text) to authenticated;
grant execute on function public.freeze_payouts(uuid, uuid, text) to authenticated;
grant execute on function public.unfreeze_payouts(uuid, uuid, text) to authenticated;
grant execute on function public.admin_payout_snapshot() to authenticated;
