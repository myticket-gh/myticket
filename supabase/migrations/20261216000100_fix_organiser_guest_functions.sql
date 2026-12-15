-- Repair organiser guest functions from 20261215180000.
-- That migration calls public.organizer_ids_for_profile(), which was removed.
-- The helper is private.organizer_ids_for_profile().
-- public.orders has no channel column. The payment method is public.payments.channel
-- (momo or card). A guest whose order has no payment channel is online.
-- Not applied to any hosted database.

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
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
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
    coalesce(
      (
        select p.channel
        from public.payments p
        where p.order_id = o.id
          and nullif(btrim(p.channel), '') is not null
        order by case when p.status = 'verified' then 0 else 1 end,
                 p.verified_at desc nulls last,
                 p.created_at desc
        limit 1
      ),
      case when o.id is not null then 'online' else null end
    ),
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
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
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
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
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
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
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
