-- 063a. Saved events, reminder preferences, blocked organisers, feedback.
-- Not applied to any hosted database from this build.
-- Events have no city column. list_saved_events splits " · " out of venue_name.

alter table public.profiles
  add column if not exists email_reminders boolean not null default true,
  add column if not exists whatsapp_reminders boolean not null default true,
  add column if not exists daily_sales_email boolean not null default true;

alter table public.profiles drop constraint if exists profiles_appearance_chk;
alter table public.profiles
  add constraint profiles_appearance_chk check (appearance in ('system', 'light', 'dark'));

create table public.saved_events (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (profile_id, event_id)
);

create index saved_events_event_idx on public.saved_events (event_id);

comment on table public.saved_events is
  'Events a buyer saved on their account. Own rows only.';

create table public.blocked_organisers (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  source text not null default 'report',
  created_at timestamptz not null default pg_catalog.now(),
  primary key (profile_id, organizer_id),
  constraint blocked_organisers_source_chk check (
    pg_catalog.char_length(pg_catalog.btrim(source)) between 1 and 40
  )
);

create index blocked_organisers_organizer_idx on public.blocked_organisers (organizer_id);

comment on table public.blocked_organisers is
  'Organisers a buyer blocked. The list returns the name, the date, and the source.';

create table public.feedback_messages (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  topic text not null,
  message text not null,
  screenshot_path text,
  created_at timestamptz not null default pg_catalog.now(),
  constraint feedback_messages_topic_chk check (topic in ('idea', 'broke', 'other')),
  constraint feedback_messages_message_chk check (
    pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 4000
  ),
  constraint feedback_messages_shot_chk check (
    screenshot_path is null or pg_catalog.char_length(screenshot_path) between 1 and 200
  )
);

create index feedback_messages_profile_idx on public.feedback_messages (profile_id);

comment on table public.feedback_messages is
  'Account feedback. No client access. Insert only through submit_feedback. Screenshot files are not stored yet.';

alter table public.saved_events enable row level security;
alter table public.blocked_organisers enable row level security;
alter table public.feedback_messages enable row level security;

revoke all on table public.saved_events from public, anon, authenticated;
revoke all on table public.blocked_organisers from public, anon, authenticated;
revoke all on table public.feedback_messages from public, anon, authenticated, service_role;

grant select, insert, delete on table public.saved_events to authenticated;
grant select, insert, delete on table public.blocked_organisers to authenticated;

create policy saved_events_own on public.saved_events
  for all to authenticated
  using (profile_id = (select private.current_profile_id()))
  with check (profile_id = (select private.current_profile_id()));

create policy blocked_organisers_own on public.blocked_organisers
  for all to authenticated
  using (profile_id = (select private.current_profile_id()))
  with check (profile_id = (select private.current_profile_id()));

create or replace function public.set_saved_event(p_event_id uuid, p_saved boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if p_saved is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_saved');
  end if;
  if p_event_id is null or not exists (select 1 from public.events e where e.id = p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if p_saved then
    insert into public.saved_events (profile_id, event_id)
    values (v_profile, p_event_id)
    on conflict (profile_id, event_id) do nothing;
  else
    delete from public.saved_events
    where profile_id = v_profile and event_id = p_event_id;
  end if;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.list_saved_events()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_rows jsonb;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return '[]'::jsonb;
  end if;

  with saved as (
    select s.created_at, e.id, e.slug, e.title, e.poster_url, e.starts_at, e.venue_name
    from public.saved_events s
    join public.events e on e.id = s.event_id
    where s.profile_id = v_profile
  ),
  tiers as (
    select
      t.event_id,
      t.price_pesewas,
      pg_catalog.greatest(t.admits_count, 1) as admits_count,
      t.sort_order,
      pg_catalog.greatest(
        t.quantity
        - pg_catalog.coalesce((
            select pg_catalog.sum(h.quantity)::int
            from public.ticket_holds h
            where h.tier_id = t.id
              and h.status = 'active'
              and h.expires_at > pg_catalog.now()
          ), 0)
        - pg_catalog.coalesce((
            select pg_catalog.sum(oi.quantity)::int
            from public.order_items oi
            join public.orders o on o.id = oi.order_id
            where oi.tier_id = t.id
              and o.status = 'paid'
          ), 0),
        0
      ) as remaining
    from public.ticket_tiers t
    where t.event_id in (select saved.id from saved)
  )
  select pg_catalog.coalesce(pg_catalog.jsonb_agg(item order by item_created desc), '[]'::jsonb)
  into v_rows
  from (
    select
      saved.created_at as item_created,
      pg_catalog.jsonb_build_object(
        'event_id', saved.id,
        'slug', saved.slug,
        'title', saved.title,
        'poster_url', saved.poster_url,
        'starts_at', saved.starts_at,
        'venue', case
          when pg_catalog.strpos(pg_catalog.coalesce(saved.venue_name, ''), ' · ') > 0
            then pg_catalog.split_part(saved.venue_name, ' · ', 1)
          else pg_catalog.coalesce(saved.venue_name, '')
        end,
        'city', case
          when pg_catalog.strpos(pg_catalog.coalesce(saved.venue_name, ''), ' · ') > 0
            then pg_catalog.split_part(saved.venue_name, ' · ', 2)
          else ''
        end,
        'price_pesewas', (
          select (private.quote_order_fees(pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object(
              'unit_price_pesewas', pick.price_pesewas,
              'quantity', 1,
              'admits_count', pick.admits_count
            )
          )) ->> 'buyer_total_pesewas')::int
          from tiers pick
          where pick.event_id = saved.id
          order by case when pick.remaining > 0 then 0 else 1 end, pick.price_pesewas, pick.sort_order
          limit 1
        ),
        'sold_out', not exists (
          select 1 from tiers open_tier
          where open_tier.event_id = saved.id and open_tier.remaining > 0
        )
      ) as item
    from saved
  ) listed;

  return v_rows;
end;
$fn$;

create or replace function public.set_account_appearance(p_appearance text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if p_appearance is null or p_appearance not in ('system', 'light', 'dark') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_appearance');
  end if;
  update public.profiles
  set appearance = p_appearance
  where id = v_profile;
  return pg_catalog.jsonb_build_object('ok', true, 'appearance', p_appearance);
end;
$fn$;

create or replace function public.set_reminder_prefs(
  p_email boolean,
  p_whatsapp boolean,
  p_daily_sales boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if p_email is null or p_whatsapp is null or p_daily_sales is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_prefs');
  end if;
  update public.profiles
  set email_reminders = p_email,
      whatsapp_reminders = p_whatsapp,
      daily_sales_email = p_daily_sales
  where id = v_profile;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.list_blocked_organisers()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_rows jsonb;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return '[]'::jsonb;
  end if;
  select pg_catalog.coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'organizer_id', b.organizer_id,
      'name', o.display_name,
      'source', b.source,
      'blocked_at', b.created_at
    )
    order by b.created_at desc
  ), '[]'::jsonb)
  into v_rows
  from public.blocked_organisers b
  join public.organizers o on o.id = b.organizer_id
  where b.profile_id = v_profile;
  return v_rows;
end;
$fn$;

create or replace function public.unblock_organiser(p_organizer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_removed int;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if p_organizer_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_blocked');
  end if;
  delete from public.blocked_organisers
  where profile_id = v_profile and organizer_id = p_organizer_id;
  get diagnostics v_removed = row_count;
  if v_removed = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_blocked');
  end if;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.submit_feedback(
  p_topic text,
  p_message text,
  p_screenshot_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_topic text;
  v_message text;
  v_shot text;
  v_id uuid;
begin
  v_profile := private.current_profile_id();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  v_topic := pg_catalog.btrim(pg_catalog.coalesce(p_topic, ''));
  v_message := pg_catalog.btrim(pg_catalog.coalesce(p_message, ''));
  v_shot := pg_catalog.nullif(pg_catalog.btrim(pg_catalog.coalesce(p_screenshot_path, '')), '');
  if v_topic not in ('idea', 'broke', 'other') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_topic');
  end if;
  if pg_catalog.char_length(v_message) = 0 or pg_catalog.char_length(v_message) > 4000 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'empty');
  end if;
  if v_shot is not null and pg_catalog.char_length(v_shot) > 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_screenshot');
  end if;
  insert into public.feedback_messages (profile_id, topic, message, screenshot_path)
  values (v_profile, v_topic, v_message, v_shot)
  returning id into v_id;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

revoke all on function public.set_saved_event(uuid, boolean) from public, anon, authenticated;
revoke all on function public.list_saved_events() from public, anon, authenticated;
revoke all on function public.set_account_appearance(text) from public, anon, authenticated;
revoke all on function public.set_reminder_prefs(boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.list_blocked_organisers() from public, anon, authenticated;
revoke all on function public.unblock_organiser(uuid) from public, anon, authenticated;
revoke all on function public.submit_feedback(text, text, text) from public, anon, authenticated;

grant execute on function public.set_saved_event(uuid, boolean) to authenticated;
grant execute on function public.list_saved_events() to authenticated;
grant execute on function public.set_account_appearance(text) to authenticated;
grant execute on function public.set_reminder_prefs(boolean, boolean, boolean) to authenticated;
grant execute on function public.list_blocked_organisers() to authenticated;
grant execute on function public.unblock_organiser(uuid) to authenticated;
grant execute on function public.submit_feedback(text, text, text) to authenticated;
