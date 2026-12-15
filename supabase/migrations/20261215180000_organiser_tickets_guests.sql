-- Organiser ticket sales periods and guest check-in.
-- Not applied to any hosted database. Apply on a local or staging database only.

alter table public.ticket_tiers
  add column if not exists sales_opens_at timestamptz,
  add column if not exists sales_closes_at timestamptz,
  add column if not exists hide_after_close boolean not null default false,
  add column if not exists max_per_order int;

alter table public.ticket_tiers drop constraint if exists ticket_tiers_max_per_order_chk;
alter table public.ticket_tiers
  add constraint ticket_tiers_max_per_order_chk
  check (max_per_order is null or (max_per_order >= 1 and max_per_order <= 10));

alter table public.ticket_tiers drop constraint if exists ticket_tiers_sales_window_chk;
alter table public.ticket_tiers
  add constraint ticket_tiers_sales_window_chk
  check (sales_opens_at is null or sales_closes_at is null or sales_closes_at > sales_opens_at);

alter table public.tickets
  add column if not exists not_going_at timestamptz;

comment on column public.tickets.not_going_at is
  'Set when a free ticket is marked not going. Frees the spot. Paid tickets are not refunded here.';

create index if not exists tickets_not_going_idx
  on public.tickets (event_id)
  where not_going_at is not null;

-- Same body as 20251202150000, plus not-going free tickets return to the remaining count.
create or replace function private.public_event(p_slug text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_host text;
  v_tiers jsonb;
  v_cap int;
  v_committed int;
  v_free boolean;
  v_graduated boolean;
  v_blocked boolean;
begin
  select * into v_event from public.events where slug = p_slug;
  if v_event.id is null or v_event.status not in ('published', 'ended', 'cancelled') then
    return pg_catalog.jsonb_build_object('found', false);
  end if;
  if v_event.visibility = 'private' and v_event.private_key is distinct from nullif(p_key, '') then
    return pg_catalog.jsonb_build_object('found', true, 'private', true);
  end if;

  select display_name into v_host from public.organizers where id = v_event.organizer_id;

  v_free := not exists (
    select 1 from public.ticket_tiers t
    where t.event_id = v_event.id and t.price_pesewas > 0
  );
  if v_free then
    v_blocked := false;
  else
    v_graduated := private.organiser_graduated(v_event.organizer_id);
    if v_graduated then
      v_cap := coalesce(v_event.sales_cap_pesewas, 1000000);
      v_committed := private.sales_committed(v_event.organizer_id, v_event.id);
    else
      select coalesce(o.sales_cap_pesewas, 300000) into v_cap
      from public.organizers o where o.id = v_event.organizer_id;
      v_committed := private.sales_committed(v_event.organizer_id, null);
    end if;
    v_blocked := v_committed >= coalesce(v_cap, 300000);
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'price_pesewas', t.price_pesewas,
    'admits_count', t.admits_count,
    'remaining', least(
      t.quantity,
      greatest(
        t.quantity
        - coalesce((
            select pg_catalog.sum(h.quantity) from public.ticket_holds h
            where h.tier_id = t.id and h.status = 'active' and h.expires_at > pg_catalog.now()
          ), 0::bigint)::int
        - coalesce((
            select pg_catalog.sum(oi.quantity) from public.order_items oi
            join public.orders o on o.id = oi.order_id
            where oi.tier_id = t.id and o.status = 'paid'
          ), 0::bigint)::int
        + coalesce((
            select pg_catalog.count(*)::int from public.tickets tk
            join public.orders o on o.id = tk.order_id
            where tk.tier_id = t.id and tk.not_going_at is not null and o.status = 'paid'
          ), 0),
        0)
    )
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
    'cap_blocked', v_blocked
  );
end;
$fn$;

create or replace function public.organiser_guest_list(p_event_id uuid, p_query text default '')
returns table (
  ticket_id uuid,
  holder_name text,
  tier_name text,
  price_pesewas int,
  admits_count int,
  coupon_code text,
  bought_at timestamptz,
  channel text,
  checked_in_at timestamptz,
  not_going_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_query text := replace(replace(btrim(coalesce(p_query, '')), '%', ''), '_', '');
begin
  if auth.uid() is null then
    return;
  end if;
  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null or v_org not in (select public.organizer_ids_for_profile()) then
    return;
  end if;
  return query
  select
    t.id,
    t.holder_name,
    tier.name,
    tier.price_pesewas,
    tier.admits_count,
    o.coupon_code,
    coalesce(t.issued_at, t.created_at),
    o.channel,
    scan.scanned_at,
    t.not_going_at
  from public.tickets t
  join public.ticket_tiers tier on tier.id = t.tier_id
  left join public.orders o on o.id = t.order_id
  left join lateral (
    select s.scanned_at
    from public.ticket_scans s
    where s.ticket_id = t.id and s.admitted
    order by s.scanned_at desc
    limit 1
  ) scan on true
  where t.event_id = p_event_id
    and t.voided_at is null
    and (
      v_query = ''
      or t.holder_name ilike '%' || v_query || '%'
      or tier.name ilike '%' || v_query || '%'
      or o.coupon_code ilike '%' || v_query || '%'
      or t.public_token = v_query
    );
end;
$fn$;

comment on function public.organiser_guest_list(uuid, text) is
  'Name, ticket type, coupon code and check-in only. Does not return phone, email, backup code, or ticket secrets.';

create or replace function public.organiser_save_tier(
  p_event_id uuid,
  p_tier_id uuid,
  p_name text,
  p_price_pesewas int,
  p_quantity int,
  p_sales_opens_at timestamptz,
  p_sales_closes_at timestamptz,
  p_hide_after_close boolean,
  p_max_per_order int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_id uuid;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null or v_org not in (select public.organizer_ids_for_profile()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_name is null or char_length(btrim(p_name)) < 1 or char_length(btrim(p_name)) > 60
     or p_price_pesewas is null or p_price_pesewas < 0
     or p_quantity is null or p_quantity < 1 or p_quantity > 100000
     or (p_max_per_order is not null and (p_max_per_order < 1 or p_max_per_order > 10))
     or (p_sales_opens_at is not null and p_sales_closes_at is not null and p_sales_closes_at <= p_sales_opens_at) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;
  if p_tier_id is null then
    insert into public.ticket_tiers (
      event_id, name, price_pesewas, quantity, admits_count, sort_order,
      sales_opens_at, sales_closes_at, hide_after_close, max_per_order
    )
    values (
      p_event_id, btrim(p_name), p_price_pesewas, p_quantity, 1,
      coalesce((select max(sort_order) + 1 from public.ticket_tiers where event_id = p_event_id), 1),
      p_sales_opens_at, p_sales_closes_at, coalesce(p_hide_after_close, false), p_max_per_order
    )
    returning id into v_id;
  else
    update public.ticket_tiers
    set name = btrim(p_name),
        price_pesewas = p_price_pesewas,
        quantity = p_quantity,
        sales_opens_at = p_sales_opens_at,
        sales_closes_at = p_sales_closes_at,
        hide_after_close = coalesce(p_hide_after_close, false),
        max_per_order = p_max_per_order
    where id = p_tier_id and event_id = p_event_id
    returning id into v_id;
    if v_id is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

create or replace function public.organiser_check_in(p_event_id uuid, p_ticket_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_ticket uuid;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null or v_org not in (select public.organizer_ids_for_profile()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select t.id into v_ticket
  from public.tickets t
  where t.id = p_ticket_id and t.event_id = p_event_id and t.voided_at is null and t.not_going_at is null;
  if v_ticket is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (select 1 from public.ticket_scans s where s.ticket_id = v_ticket and s.admitted) then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;
  insert into public.ticket_scans (ticket_id, method, verdict, reason, admitted, scanned_at, client_scan_id)
  values (v_ticket, 'manual', 'valid', 'Manual check-in', true, pg_catalog.now(), gen_random_uuid()::text);
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.organiser_mark_not_going(p_event_id uuid, p_ticket_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_price int;
  v_ticket uuid;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null or v_org not in (select public.organizer_ids_for_profile()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select t.id, tier.price_pesewas into v_ticket, v_price
  from public.tickets t
  join public.ticket_tiers tier on tier.id = t.tier_id
  where t.id = p_ticket_id and t.event_id = p_event_id and t.voided_at is null;
  if v_ticket is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if coalesce(v_price, 0) > 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'paid');
  end if;
  if exists (select 1 from public.ticket_scans s where s.ticket_id = v_ticket and s.admitted) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'checked_in');
  end if;
  update public.tickets set not_going_at = coalesce(not_going_at, pg_catalog.now()) where id = v_ticket;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function public.organiser_guest_list(uuid, text) from public, anon;
revoke all on function public.organiser_save_tier(uuid, uuid, text, int, int, timestamptz, timestamptz, boolean, int) from public, anon;
revoke all on function public.organiser_check_in(uuid, uuid) from public, anon;
revoke all on function public.organiser_mark_not_going(uuid, uuid) from public, anon;
grant execute on function public.organiser_guest_list(uuid, text) to authenticated;
grant execute on function public.organiser_save_tier(uuid, uuid, text, int, int, timestamptz, timestamptz, boolean, int) to authenticated;
grant execute on function public.organiser_check_in(uuid, uuid) to authenticated;
grant execute on function public.organiser_mark_not_going(uuid, uuid) to authenticated;
