-- 059a. The report page's five reasons, plus a contact-us inbox.
-- pay_outside stays: the event page still files it.
-- This migration is not applied to any hosted database from the build.

alter table public.reports drop constraint reports_type_chk;

alter table public.reports
  add constraint reports_type_chk check (
    report_type in ('scam', 'pay_outside', 'didnt_happen', 'unsafe', 'copied', 'other')
  );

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
  if p_type is null or p_type not in ('scam', 'pay_outside', 'didnt_happen', 'unsafe', 'copied', 'other') then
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

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  topic text not null,
  message text not null,
  created_at timestamptz not null default pg_catalog.now(),
  constraint contact_messages_email_chk check (
    pg_catalog.length(pg_catalog.btrim(email)) between 3 and 200
    and pg_catalog.position('@' in pg_catalog.btrim(email)) > 1
  ),
  constraint contact_messages_topic_chk check (
    topic in ('My ticket', 'Payments and refunds', 'Selling tickets', 'Press', 'Something else')
  ),
  constraint contact_messages_message_chk check (
    pg_catalog.length(pg_catalog.btrim(message)) > 0
    and pg_catalog.length(message) <= 4000
  )
);

comment on table public.contact_messages is
  'A message from the contact page. Visitors insert only through submit_contact_message.';

alter table public.contact_messages enable row level security;

revoke all on table public.contact_messages from public, anon, authenticated, service_role;

create function public.submit_contact_message(
  p_email text,
  p_topic text,
  p_message text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_email text;
  v_topic text;
  v_message text;
begin
  v_email := pg_catalog.btrim(coalesce(p_email, ''));
  v_topic := pg_catalog.btrim(coalesce(p_topic, ''));
  v_message := pg_catalog.btrim(coalesce(p_message, ''));
  if pg_catalog.length(v_email) < 3
     or pg_catalog.length(v_email) > 200
     or pg_catalog.position('@' in v_email) < 2 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;
  if v_topic not in ('My ticket', 'Payments and refunds', 'Selling tickets', 'Press', 'Something else') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_topic');
  end if;
  if pg_catalog.length(v_message) = 0 or pg_catalog.length(v_message) > 4000 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_message');
  end if;
  insert into public.contact_messages (email, topic, message)
  values (v_email, v_topic, v_message)
  returning id into v_id;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

revoke all on function public.submit_contact_message(text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_contact_message(text, text, text) to service_role;
