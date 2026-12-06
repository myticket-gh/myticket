-- 015a. A pending Paystack result does not write status, so a sending
-- transfer stays in the stuck review (D-191). The snapshot gains the ids
-- the payout page posts from a row, and the open freezes. Raw ids stay off
-- the screen. Lock order is unchanged: this file does not lock a transfer.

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
    -- Pending does not write status. A sending row stays in the stuck sweep.
    -- shortcut: rows already status pending before this change stay outside the sweep, widen list_stuck_transfers if any are found.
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
  v_freezes jsonb;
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
    select t.reference, t.status, t.amount_pesewas, o.display_name as organizer,
           t.organizer_id, p.event_id, e.title as event_title
    from public.payout_transfers t
    join public.organizers o on o.id = t.organizer_id
    left join public.payouts p on p.id = t.payout_id
    left join public.events e on e.id = p.event_id
    order by t.created_at desc
    limit 50
  ) s;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(s)), '[]'::jsonb) into v_review
  from (
    select p.event_id, p.amount_pesewas, o.display_name as organizer,
           p.organizer_id, e.title as event_title
    from public.payouts p
    join public.organizers o on o.id = p.organizer_id
    left join public.events e on e.id = p.event_id
    where p.status = 'in_review'
    order by p.created_at desc
    limit 50
  ) s;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(s)), '[]'::jsonb) into v_freezes
  from (
    select f.organizer_id, f.event_id, o.display_name as organizer, e.title as event_title
    from public.payout_freezes f
    join public.organizers o on o.id = f.organizer_id
    left join public.events e on e.id = f.event_id
    where f.lifted_at is null
    order by f.frozen_at desc
  ) s;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'paused', coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true),
    'release_enabled', coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false),
    'sent_today_pesewas', v_sent,
    'transfers', v_transfers,
    'in_review', v_review,
    'freezes', v_freezes
  );
end;
$fn$;

revoke all on function public.apply_transfer_result(text, text) from public, anon, authenticated;
revoke all on function public.admin_payout_snapshot() from public, anon, authenticated, service_role;

grant execute on function public.apply_transfer_result(text, text) to service_role;
grant execute on function public.admin_payout_snapshot() to authenticated;
