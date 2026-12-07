-- 018. A daily report cap pauses that one event's payouts.
-- New migration only. Does not edit an applied file and does not send money.
-- The organiser notice is a new outbox kind because payout_freeze includes the
-- owner's written reason and does not say ticket sales continue.

alter table public.payout_freezes
  add column source text not null default 'owner';

alter table public.payout_freezes
  add constraint payout_freezes_source_check
  check (source in ('owner', 'system'));

alter table public.payout_freezes
  alter column frozen_by drop not null;

alter table public.payout_freezes
  add constraint payout_freezes_frozen_by_source_check
  check (
    (source = 'owner' and frozen_by is not null)
    or (source = 'system' and frozen_by is null)
  );

comment on column public.payout_freezes.source is
  'owner: a person froze payouts. system: the daily report cap paused this event.';

create function private.pause_event_payout_for_daily_reports(p_organizer_id uuid, p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_title text;
  v_email text;
  v_reason constant text := 'Daily report limit reached. Payouts for this event are paused while My Ticket reviews it. Ticket sales continue.';
  v_text text;
begin
  if exists (
    select 1 from public.payout_freezes f
    where f.event_id = p_event_id and f.lifted_at is null
  ) then
    return;
  end if;

  begin
    insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by, source)
    values (p_organizer_id, p_event_id, v_reason, null, 'system')
    returning id into v_id;
  exception
    when unique_violation then
      return;
  end;

  select e.title into v_title from public.events e where e.id = p_event_id;
  select u.email into v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = p_organizer_id;

  v_text :=
    'Payouts for ' || coalesce(nullif(pg_catalog.btrim(v_title), ''), 'this event')
    || ' are paused while My Ticket reviews it. Ticket sales continue. You will hear back.';

  insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
  values (
    'email',
    'event_payout_paused',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'Payouts paused while My Ticket reviews an event',
      'text', v_text
    ),
    'event-payout-paused:' || v_id::text
  );

  perform private.audit_log_insert_svc(
    null,
    'system',
    'payout.freeze',
    'payout_freeze',
    pg_catalog.jsonb_build_object(
      'source', 'system',
      'reason', v_reason,
      'organizer_id', p_organizer_id,
      'event_id', p_event_id
    )
  );
end;
$fn$;

revoke all on function private.pause_event_payout_for_daily_reports(uuid, uuid)
  from public, anon, authenticated, service_role;

create or replace function public.submit_event_report(
  p_event_id uuid,
  p_type text,
  p_details text,
  p_contact text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_id uuid;
  v_contact text;
  v_actor uuid;
  v_day int;
  v_hour int;
begin
  select * into v_event from public.events where id = p_event_id;
  if p_event_id is null
     or v_event.id is null
     or v_event.visibility is distinct from 'public'
     or v_event.status not in ('published', 'ended', 'cancelled') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if p_type is null or p_type not in ('scam', 'pay_outside', 'didnt_happen') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_type');
  end if;
  if p_details is null
     or pg_catalog.length(pg_catalog.btrim(p_details)) = 0
     or pg_catalog.length(pg_catalog.btrim(p_details)) > 4000 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'details_required');
  end if;

  v_contact := nullif(pg_catalog.btrim(coalesce(p_contact, '')), '');
  if v_contact is not null and pg_catalog.length(v_contact) > 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact_too_long');
  end if;

  -- Serialize filings for this event. Three in an hour, or twenty in 24 hours, is rate_limit.
  perform 1 from public.events where id = v_event.id for update;
  select count(*)::int into v_day
  from public.reports r
  where r.event_id = v_event.id
    and r.created_at > pg_catalog.now() - interval '24 hours';
  select count(*)::int into v_hour
  from public.reports r
  where r.event_id = v_event.id
    and r.created_at > pg_catalog.now() - interval '1 hour';

  if v_day >= 20 then
    -- A lift holds. This backfill runs only when no system row exists yet, lifted or not.
    if not exists (
      select 1 from public.payout_freezes f
      where f.event_id = v_event.id and f.source = 'system'
    ) then
      perform private.pause_event_payout_for_daily_reports(v_event.organizer_id, v_event.id);
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'rate_limit');
  end if;
  if v_hour >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'rate_limit');
  end if;

  insert into public.reports (event_id, organizer_id, report_type, details, contact, status)
  values (v_event.id, v_event.organizer_id, p_type, pg_catalog.btrim(p_details), v_contact, 'open')
  returning id into v_id;

  select p.id into v_actor from public.profiles p where p.user_id = (select auth.uid());
  perform private.audit_log_insert_svc(
    v_actor,
    case when v_actor is null then 'system' else 'user' end,
    'report.submit',
    'report',
    pg_catalog.jsonb_build_object('event_id', v_event.id, 'report_type', p_type)
  );

  if v_day = 19 then
    perform private.pause_event_payout_for_daily_reports(v_event.organizer_id, v_event.id);
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

revoke all on function public.submit_event_report(uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_event_report(uuid, text, text, text) to service_role;

create function public.record_organizer_name_check(
  p_organizer_id uuid,
  p_name_matches boolean,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_name text;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  if p_name_matches is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'name_required');
  end if;
  if not exists (select 1 from public.organizers o where o.id = p_organizer_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  v_actor := (v_gate ->> 'actor_id')::uuid;
  select pg_catalog.btrim(p.display_name) into v_name
  from public.profiles p
  where p.id = v_actor;
  if v_name is null or v_name = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'name_required');
  end if;

  insert into public.organizer_verifications (
    organizer_id, ghana_card_verified_at, name_matches, checked_by
  ) values (
    p_organizer_id, pg_catalog.now(), p_name_matches, v_name
  )
  on conflict (organizer_id) do update
    set ghana_card_verified_at = excluded.ghana_card_verified_at,
        name_matches = excluded.name_matches,
        checked_by = excluded.checked_by;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'organizer.name_check',
    'organizer_verification',
    pg_catalog.jsonb_build_object(
      'organizer_id', p_organizer_id,
      'name_matches', p_name_matches,
      'reason', pg_catalog.btrim(p_reason)
    )
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function public.record_organizer_name_check(uuid, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.record_organizer_name_check(uuid, boolean, text) to authenticated;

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
    select f.organizer_id, f.event_id, f.source, o.display_name as organizer, e.title as event_title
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
