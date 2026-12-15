-- 060b organiser coupons, guests, hosts and create-event extras.
-- Written here and not applied to any hosted database.
-- A guest-list row records a request. It does not issue a ticket or send a message.
-- A host invite records the contact. It does not send a link or a code.

alter table public.tickets
  add column if not exists is_guest_list boolean not null default false;

comment on column public.tickets.is_guest_list is
  'Reserved for a later guest-list ticket. Recording a request does not set this column.';

alter table public.events
  add column if not exists day_span text not null default 'one';

alter table public.events
  drop constraint if exists events_day_span_chk,
  add constraint events_day_span_chk check (day_span in ('one', 'several'));

create table if not exists public.guest_list_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  holder_name text not null,
  channel text not null,
  contact text not null,
  status text not null default 'recorded',
  created_at timestamptz not null default pg_catalog.now(),
  constraint guest_list_requests_name_chk check (char_length(holder_name) between 1 and 80),
  constraint guest_list_requests_channel_chk check (channel in ('email', 'phone')),
  constraint guest_list_requests_contact_chk check (char_length(contact) between 3 and 120),
  constraint guest_list_requests_status_chk check (status = 'recorded')
);

create table if not exists public.host_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  channel text not null,
  contact text not null,
  role text not null,
  status text not null default 'recorded',
  created_at timestamptz not null default pg_catalog.now(),
  constraint host_invites_channel_chk check (channel in ('email', 'phone')),
  constraint host_invites_contact_chk check (char_length(contact) between 3 and 120),
  constraint host_invites_role_chk check (role in ('cohost', 'gate')),
  constraint host_invites_status_chk check (status = 'recorded')
);

create table if not exists public.event_lineup (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  sort_order int not null,
  name text not null,
  detail text not null default '',
  constraint event_lineup_name_chk check (char_length(name) between 1 and 80),
  constraint event_lineup_detail_chk check (char_length(detail) <= 120),
  constraint event_lineup_sort_chk check (sort_order between 0 and 24)
);

create table if not exists public.event_good_to_know (
  event_id uuid primary key references public.events (id) on delete cascade,
  age text,
  dress_code text not null default '',
  doors text not null default '',
  reentry boolean not null default false,
  parking text not null default '',
  access_note text not null default '',
  updated_at timestamptz not null default pg_catalog.now(),
  constraint event_good_to_know_age_chk check (age is null or age in ('all', '16', '18', '21')),
  constraint event_good_to_know_dress_chk check (char_length(dress_code) <= 80),
  constraint event_good_to_know_doors_chk check (char_length(doors) <= 80),
  constraint event_good_to_know_parking_chk check (char_length(parking) <= 160),
  constraint event_good_to_know_access_chk check (char_length(access_note) <= 160)
);

create table if not exists public.event_days (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  sort_order int not null,
  label text not null,
  hours text not null default '',
  constraint event_days_label_chk check (char_length(label) between 1 and 40),
  constraint event_days_hours_chk check (char_length(hours) <= 40),
  constraint event_days_sort_chk check (sort_order between 0 and 23)
);

create table if not exists public.event_passes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  sort_order int not null,
  name text not null,
  cover_label text not null default '',
  price_pesewas int not null,
  quantity int not null,
  constraint event_passes_name_chk check (char_length(name) between 1 and 40),
  constraint event_passes_cover_chk check (char_length(cover_label) <= 80),
  constraint event_passes_price_chk check (price_pesewas >= 0),
  constraint event_passes_quantity_chk check (quantity between 0 and 100000),
  constraint event_passes_sort_chk check (sort_order between 0 and 23)
);

create index if not exists guest_list_requests_event_idx on public.guest_list_requests (event_id);
create index if not exists host_invites_event_idx on public.host_invites (event_id, created_at);
create index if not exists event_lineup_event_idx on public.event_lineup (event_id, sort_order);
create index if not exists event_days_event_idx on public.event_days (event_id, sort_order);
create index if not exists event_passes_event_idx on public.event_passes (event_id, sort_order);

alter table public.guest_list_requests enable row level security;
alter table public.host_invites enable row level security;
alter table public.event_lineup enable row level security;
alter table public.event_good_to_know enable row level security;
alter table public.event_days enable row level security;
alter table public.event_passes enable row level security;

revoke all on table public.guest_list_requests from public, anon, authenticated, service_role;
revoke all on table public.host_invites from public, anon, authenticated, service_role;
revoke all on table public.event_lineup from public, anon, authenticated, service_role;
revoke all on table public.event_good_to_know from public, anon, authenticated, service_role;
revoke all on table public.event_days from public, anon, authenticated, service_role;
revoke all on table public.event_passes from public, anon, authenticated, service_role;

grant select, insert on table public.guest_list_requests to authenticated;
grant select, insert on table public.host_invites to authenticated;
grant select, insert, update, delete on table public.event_lineup to authenticated;
grant select, insert, update on table public.event_good_to_know to authenticated;
grant select, insert, update, delete on table public.event_days to authenticated;
grant select, insert, update, delete on table public.event_passes to authenticated;

grant select, insert, update, delete on table public.guest_list_requests to service_role;
grant select, insert, update, delete on table public.host_invites to service_role;
grant select, insert, update, delete on table public.event_lineup to service_role;
grant select, insert, update, delete on table public.event_good_to_know to service_role;
grant select, insert, update, delete on table public.event_days to service_role;
grant select, insert, update, delete on table public.event_passes to service_role;

-- Owner only. The contact is the guest's, so a co-host cannot read it.
drop policy if exists guest_list_requests_owner on public.guest_list_requests;
create policy guest_list_requests_owner on public.guest_list_requests
  for all to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = guest_list_requests.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = guest_list_requests.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

drop policy if exists host_invites_owner on public.host_invites;
create policy host_invites_owner on public.host_invites
  for all to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = host_invites.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = host_invites.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

drop policy if exists event_lineup_member on public.event_lineup;
create policy event_lineup_member on public.event_lineup
  for all to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_lineup.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  )
  with check (
    exists (
      select 1 from public.events e
      where e.id = event_lineup.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists event_good_to_know_member on public.event_good_to_know;
create policy event_good_to_know_member on public.event_good_to_know
  for all to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_good_to_know.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  )
  with check (
    exists (
      select 1 from public.events e
      where e.id = event_good_to_know.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists event_days_select_member on public.event_days;
create policy event_days_select_member on public.event_days
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_days.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists event_days_write_owner on public.event_days;
create policy event_days_write_owner on public.event_days
  for all to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

drop policy if exists event_passes_select_member on public.event_passes;
create policy event_passes_select_member on public.event_passes
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_passes.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists event_passes_write_owner on public.event_passes;
create policy event_passes_write_owner on public.event_passes
  for all to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

-- Postgres allows several permissive policies. Owner write is FOR ALL, which also
-- grants select, so a co-host still matches the select policy and an owner matches both.

create or replace function public.guard_coupon_limits()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_member text;
  v_max integer;
  v_min integer;
begin
  v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.event_id is null or new.kind is null then
    return new;
  end if;
  select m.role into v_member
  from public.events e
  join public.organizer_members m on m.organizer_id = e.organizer_id
  join public.profiles p on p.id = m.profile_id
  where e.id = new.event_id
    and p.user_id = (select auth.uid())
  limit 1;
  if v_member is null then
    raise exception 'coupon_limit' using errcode = '42501';
  end if;
  select max(t.price_pesewas), min(t.price_pesewas) filter (where t.price_pesewas > 0)
    into v_max, v_min
  from public.ticket_tiers t
  where t.event_id = new.event_id;
  if new.kind = 'percent' then
    if new.percent_off is null or new.percent_off < 1 or new.percent_off > 100 then
      raise exception 'coupon_price' using errcode = '42501';
    end if;
    if v_member <> 'owner' and new.percent_off > 50 then
      raise exception 'coupon_limit' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.kind = 'fixed' then
    if new.amount_off_pesewas is null or new.amount_off_pesewas < 1 then
      raise exception 'coupon_price' using errcode = '42501';
    end if;
    if v_max is null or new.amount_off_pesewas > v_max then
      raise exception 'coupon_price' using errcode = '42501';
    end if;
    if v_member <> 'owner' and (v_min is null or new.amount_off_pesewas * 2 > v_min) then
      raise exception 'coupon_limit' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_coupon_limits() from public, anon;
grant execute on function public.guard_coupon_limits() to authenticated, service_role;

drop trigger if exists coupons_guard_limits on public.coupons;
create trigger coupons_guard_limits
  before insert or update of kind, percent_off, amount_off_pesewas on public.coupons
  for each row execute function public.guard_coupon_limits();

create or replace function public.guard_event_day_count()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_count integer;
begin
  v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  select count(*) into v_count from public.event_days where event_id = new.event_id;
  if v_count >= 7 then
    raise exception 'day_limit' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_event_day_count() from public, anon;
grant execute on function public.guard_event_day_count() to authenticated, service_role;

drop trigger if exists event_days_limit on public.event_days;
create trigger event_days_limit
  before insert on public.event_days
  for each row execute function public.guard_event_day_count();

create or replace function public.save_lineup_and_notes(
  p_event_id uuid,
  p_artists jsonb,
  p_age text,
  p_dress text,
  p_doors text,
  p_reentry boolean,
  p_parking text,
  p_access text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.events e
    where e.id = p_event_id
      and e.organizer_id in (select private.organizer_ids_for_profile())
  ) then
    raise exception 'setup_unavailable' using errcode = '42501';
  end if;
  if p_age is not null and p_age not in ('all', '16', '18', '21') then
    raise exception 'needs_fix' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_artists) is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_artists) > 24 then
    raise exception 'needs_fix' using errcode = '22023';
  end if;
  delete from public.event_lineup where event_id = p_event_id;
  insert into public.event_lineup (event_id, sort_order, name, detail)
  select p_event_id,
    (item.ord - 1)::integer,
    pg_catalog.left(pg_catalog.btrim(item.value->>'name'), 80),
    pg_catalog.left(coalesce(item.value->>'detail', ''), 120)
  from pg_catalog.jsonb_array_elements(p_artists) with ordinality as item(value, ord)
  where char_length(pg_catalog.btrim(coalesce(item.value->>'name', ''))) between 1 and 80;
  insert into public.event_good_to_know (event_id, age, dress_code, doors, reentry, parking, access_note)
  values (
    p_event_id,
    p_age,
    pg_catalog.left(coalesce(p_dress, ''), 80),
    pg_catalog.left(coalesce(p_doors, ''), 80),
    coalesce(p_reentry, false),
    pg_catalog.left(coalesce(p_parking, ''), 160),
    pg_catalog.left(coalesce(p_access, ''), 160)
  )
  on conflict (event_id) do update set
    age = excluded.age,
    dress_code = excluded.dress_code,
    doors = excluded.doors,
    reentry = excluded.reentry,
    parking = excluded.parking,
    access_note = excluded.access_note,
    updated_at = pg_catalog.now();
end;
$$;

create or replace function public.save_event_days(
  p_event_id uuid,
  p_span text,
  p_days jsonb,
  p_passes jsonb
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_span not in ('one', 'several') then
    raise exception 'needs_fix' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_days) is distinct from 'array'
    or pg_catalog.jsonb_typeof(p_passes) is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_days) > 7
    or pg_catalog.jsonb_array_length(p_passes) > 12 then
    raise exception 'day_limit' using errcode = '23514';
  end if;
  if not exists (
    select 1
    from public.events e
    join public.organizer_members m on m.organizer_id = e.organizer_id
    join public.profiles p on p.id = m.profile_id
    where e.id = p_event_id
      and p.user_id = (select auth.uid())
      and m.role = 'owner'
  ) then
    raise exception 'owner_only_dates' using errcode = '42501';
  end if;
  update public.events set day_span = p_span where id = p_event_id;
  delete from public.event_days where event_id = p_event_id;
  delete from public.event_passes where event_id = p_event_id;
  insert into public.event_days (event_id, sort_order, label, hours)
  select p_event_id,
    (item.ord - 1)::integer,
    pg_catalog.left(pg_catalog.btrim(item.value->>'label'), 40),
    pg_catalog.left(coalesce(item.value->>'hours', ''), 40)
  from pg_catalog.jsonb_array_elements(p_days) with ordinality as item(value, ord)
  where char_length(pg_catalog.btrim(coalesce(item.value->>'label', ''))) between 1 and 40;
  insert into public.event_passes (event_id, sort_order, name, cover_label, price_pesewas, quantity)
  select p_event_id,
    (item.ord - 1)::integer,
    pg_catalog.left(pg_catalog.btrim(item.value->>'name'), 40),
    pg_catalog.left(coalesce(item.value->>'cover', ''), 80),
    (item.value->>'pricePesewas')::integer,
    (item.value->>'left')::integer
  from pg_catalog.jsonb_array_elements(p_passes) with ordinality as item(value, ord)
  where char_length(pg_catalog.btrim(coalesce(item.value->>'name', ''))) between 1 and 40;
end;
$$;

revoke all on function public.save_lineup_and_notes(uuid, jsonb, text, text, text, boolean, text, text) from public, anon;
revoke all on function public.save_event_days(uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_lineup_and_notes(uuid, jsonb, text, text, text, boolean, text, text) to authenticated, service_role;
grant execute on function public.save_event_days(uuid, text, jsonb, jsonb) to authenticated, service_role;
