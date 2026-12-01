-- WhatsApp buying sessions. Guests have no profile, so this is separate from wa_chat_state.
-- The service role writes it. Buyers cannot read each other's chats.

create table if not exists public.whatsapp_sessions (
  phone text primary key,
  state jsonb not null,
  updated_at timestamptz not null default pg_catalog.now()
);

alter table public.whatsapp_sessions enable row level security;

drop policy if exists "whatsapp_sessions_deny_authenticated" on public.whatsapp_sessions;
drop policy if exists "whatsapp_sessions_deny_anon" on public.whatsapp_sessions;
create policy "whatsapp_sessions_deny_authenticated" on public.whatsapp_sessions for all to authenticated using (false) with check (false);
create policy "whatsapp_sessions_deny_anon" on public.whatsapp_sessions for all to anon using (false) with check (false);

revoke all on table public.whatsapp_sessions from public, anon, authenticated;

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

create or replace function public.whatsapp_catalogue()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.whatsapp_catalogue();
$$;

revoke all on function private.whatsapp_catalogue() from public, anon, authenticated;
revoke all on function public.whatsapp_catalogue() from public, anon;
grant execute on function private.whatsapp_catalogue() to service_role;
grant execute on function public.whatsapp_catalogue() to service_role;

create or replace function private.public_event(p_slug text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_host text;
  v_tiers jsonb;
  v_cap int;
  v_committed int;
begin
  select * into v_event from public.events where slug = p_slug;
  if v_event.id is null or v_event.status not in ('published', 'ended', 'cancelled') then
    return pg_catalog.jsonb_build_object('found', false);
  end if;
  if v_event.visibility = 'private' and v_event.private_key is distinct from nullif(p_key, '') then
    return pg_catalog.jsonb_build_object('found', true, 'private', true);
  end if;

  select display_name into v_host from public.organizers where id = v_event.organizer_id;
  select sales_cap_pesewas into v_cap from public.organizers where id = v_event.organizer_id;
  select coalesce(pg_catalog.sum(ord.face_value_pesewas), 0::bigint)::int into v_committed
  from public.orders ord
  where ord.organizer_id = v_event.organizer_id
    and (
      ord.status = 'paid'
      or (
        ord.status in ('held', 'pending_payment')
        and exists (
          select 1 from public.ticket_holds h
          where h.id = ord.hold_id and h.status = 'active' and h.expires_at > pg_catalog.now()
        )
      )
    );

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
  ) order by t.sort_order, t.name), '[]'::jsonb)
  into v_tiers
  from public.ticket_tiers t
  where t.event_id = v_event.id;

  return pg_catalog.jsonb_build_object(
    'found', true,
    'private', false,
    'id', v_event.id,
    'slug', v_event.slug,
    'title', v_event.title,
    'venue', v_event.venue_name,
    'description', v_event.description,
    'starts_at', v_event.starts_at,
    'ends_at', v_event.ends_at,
    'host_name', v_host,
    'poster_url', v_event.poster_url,
    'is_example', v_event.is_example,
    'status', v_event.status,
    'whatsapp_sales', v_event.whatsapp_sales,
    'tiers', v_tiers,
    'cap_blocked', v_committed >= coalesce(v_cap, 300000)
  );
end;
$$;
