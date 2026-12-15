-- 059b organiser settings. Written here and not applied to any hosted database.
-- Getting-in text is its own table so a published event row does not expose gate instructions.
-- Wallet backup QR, the WhatsApp event code, and the share-kit code are columns on events.
-- Promoter names, codes, and stats columns extend the existing stub. Members cannot write the stats.

alter table public.events
  add column if not exists wallet_backup_qr boolean not null default true,
  add column if not exists whatsapp_code text,
  add column if not exists share_code text;

alter table public.events
  drop constraint if exists events_whatsapp_code_chk,
  add constraint events_whatsapp_code_chk check (whatsapp_code is null or whatsapp_code ~ '^[a-z0-9]{4,16}$');

alter table public.events
  drop constraint if exists events_share_code_chk,
  add constraint events_share_code_chk check (share_code is null or share_code ~ '^[a-z0-9]{4,16}$');

create unique index if not exists events_whatsapp_code_key
  on public.events (whatsapp_code) where whatsapp_code is not null;

create unique index if not exists events_share_code_key
  on public.events (share_code) where share_code is not null;

create table if not exists public.event_getting_in (
  event_id uuid primary key references public.events (id) on delete cascade,
  instructions text not null default '',
  holders_only boolean not null default false,
  updated_at timestamptz not null default pg_catalog.now(),
  constraint event_getting_in_len_chk check (char_length(instructions) <= 500)
);

alter table public.event_getting_in enable row level security;

revoke all on table public.event_getting_in from public, anon, authenticated, service_role;
grant select, insert, update on table public.event_getting_in to authenticated;
grant select, insert, update, delete on table public.event_getting_in to service_role;

drop policy if exists event_getting_in_select_member on public.event_getting_in;
create policy event_getting_in_select_member on public.event_getting_in
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_getting_in.event_id
        and (
          e.organizer_id in (select private.organizer_ids_for_profile())
          or public.is_platform_admin()
        )
    )
  );

drop policy if exists event_getting_in_insert_member on public.event_getting_in;
create policy event_getting_in_insert_member on public.event_getting_in
  for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = event_getting_in.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists event_getting_in_update_member on public.event_getting_in;
create policy event_getting_in_update_member on public.event_getting_in
  for update to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_getting_in.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  )
  with check (
    exists (
      select 1 from public.events e
      where e.id = event_getting_in.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

alter table public.promoter_links
  add column if not exists name text,
  add column if not exists code text,
  add column if not exists note text,
  add column if not exists opens_count integer not null default 0,
  add column if not exists tickets_count integer not null default 0,
  add column if not exists sales_pesewas bigint not null default 0;

alter table public.promoter_links
  drop constraint if exists promoter_links_code_chk,
  add constraint promoter_links_code_chk check (code is null or code ~ '^[a-z0-9]{1,24}$');

alter table public.promoter_links
  drop constraint if exists promoter_links_name_chk,
  add constraint promoter_links_name_chk check (name is null or char_length(pg_catalog.btrim(name)) between 1 and 80);

alter table public.promoter_links
  drop constraint if exists promoter_links_note_chk,
  add constraint promoter_links_note_chk check (note is null or char_length(note) <= 160);

alter table public.promoter_links
  drop constraint if exists promoter_links_stats_chk,
  add constraint promoter_links_stats_chk check (opens_count >= 0 and tickets_count >= 0 and sales_pesewas >= 0);

create unique index if not exists promoter_links_event_code_key
  on public.promoter_links (event_id, code) where code is not null;

create index if not exists promoter_links_event_id_idx
  on public.promoter_links (event_id);

grant select, insert, update on table public.promoter_links to authenticated;

drop policy if exists promoter_links_insert_member on public.promoter_links;
create policy promoter_links_insert_member on public.promoter_links
  for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = promoter_links.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

drop policy if exists promoter_links_update_member on public.promoter_links;
create policy promoter_links_update_member on public.promoter_links
  for update to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = promoter_links.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  )
  with check (
    exists (
      select 1 from public.events e
      where e.id = promoter_links.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

create or replace function public.guard_promoter_stats()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.opens_count := 0;
    new.tickets_count := 0;
    new.sales_pesewas := 0;
    return new;
  end if;
  new.opens_count := old.opens_count;
  new.tickets_count := old.tickets_count;
  new.sales_pesewas := old.sales_pesewas;
  return new;
end;
$$;

drop trigger if exists promoter_links_guard_stats on public.promoter_links;
create trigger promoter_links_guard_stats
  before insert or update on public.promoter_links
  for each row execute function public.guard_promoter_stats();

create or replace function public.guard_whatsapp_sales_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  if new.whatsapp_sales is not distinct from old.whatsapp_sales then
    return new;
  end if;
  v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if not exists (
    select 1
    from public.organizer_members m
    join public.profiles p on p.id = m.profile_id
    where m.organizer_id = old.organizer_id
      and p.user_id = auth.uid()
      and m.role = 'owner'
  ) then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists events_whatsapp_sales_owner on public.events;
create trigger events_whatsapp_sales_owner
  before update on public.events
  for each row execute function public.guard_whatsapp_sales_owner();

create or replace function public.event_free_usage(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_allow integer;
  v_used integer;
  v_today integer;
  v_start timestamptz;
begin
  select e.organizer_id, e.free_ticket_allowance
    into v_org, v_allow
  from public.events e
  where e.id = p_event_id;
  if v_org is null
     or v_org not in (select private.organizer_ids_for_profile()) then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  select coalesce(pg_catalog.sum(oi.quantity * coalesce(oi.admits_count, 1)), 0)::integer
    into v_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id
    and o.status = 'paid'
    and o.face_value_pesewas = 0;
  v_start := (date_trunc('day', pg_catalog.now() at time zone 'Africa/Accra') at time zone 'Africa/Accra');
  select coalesce(pg_catalog.sum(oi.quantity * coalesce(oi.admits_count, 1)), 0)::integer
    into v_today
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id
    and o.status = 'paid'
    and o.face_value_pesewas = 0
    and o.created_at >= v_start;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'used', v_used,
    'allowance', v_allow,
    'today', v_today
  );
end;
$$;

revoke all on function public.event_free_usage(uuid) from public, anon;
grant execute on function public.event_free_usage(uuid) to authenticated;

create or replace function public.resolve_share_code(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'slug', e.slug,
    'visibility', e.visibility::text,
    'private_key', case when e.visibility = 'private' then e.private_key else null end
  )
  from public.events e
  where e.share_code = lower(pg_catalog.btrim(coalesce(p_code, '')))
    and e.status = 'published'
  limit 1;
$$;

revoke all on function public.resolve_share_code(text) from public;
grant execute on function public.resolve_share_code(text) to anon, authenticated;

-- Catalogue stays the same shape, plus the event code buyers type in the chat.
create or replace function private.whatsapp_catalogue()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', e.id,
    'slug', e.slug,
    'title', e.title,
    'whatsapp_sales', e.whatsapp_sales,
    'whatsapp_code', e.whatsapp_code,
    'status', e.status,
    'tiers', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'price_pesewas', t.price_pesewas,
        'admits_count', t.admits_count,
        'remaining', greatest(
          t.quantity
          - coalesce((
              select pg_catalog.sum(h.quantity) from public.ticket_holds h
              where h.tier_id = t.id and h.status = 'active' and h.expires_at > pg_catalog.now()
            ), 0::bigint)::int
          - coalesce((
              select pg_catalog.sum(oi.quantity) from public.order_items oi
              join public.orders o on o.id = oi.order_id
              where oi.tier_id = t.id and o.status = 'paid'
            ), 0::bigint)::int,
          0)
      )), '[]'::jsonb)
      from public.ticket_tiers t
      where t.event_id = e.id
    )
  )), '[]'::jsonb)
  from public.events e
  where e.status = 'published' and e.visibility = 'public';
$$;
