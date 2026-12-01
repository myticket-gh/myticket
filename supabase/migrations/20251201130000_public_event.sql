-- Public event read. Returns tiers and seats left, never a guest's phone or email.
-- Anon may call only this function, not the money functions.

create or replace function private.public_event(p_slug text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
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
    return jsonb_build_object('found', false);
  end if;
  if v_event.visibility = 'private' and v_event.private_key is distinct from nullif(p_key, '') then
    return jsonb_build_object('found', true, 'private', true);
  end if;

  select display_name into v_host from public.organizers where id = v_event.organizer_id;
  select sales_cap_pesewas into v_cap from public.organizers where id = v_event.organizer_id;
  select coalesce(sum(ord.face_value_pesewas), 0) into v_committed
  from public.orders ord
  where ord.organizer_id = v_event.organizer_id
    and (
      ord.status = 'paid'
      or (
        ord.status in ('held', 'pending_payment')
        and exists (
          select 1 from public.ticket_holds h
          where h.id = ord.hold_id and h.status = 'active' and h.expires_at > now()
        )
      )
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'price_pesewas', t.price_pesewas,
    'admits_count', t.admits_count,
    'remaining', greatest(
      t.quantity
      - coalesce((
          select sum(h.quantity) from public.ticket_holds h
          where h.tier_id = t.id and h.status = 'active' and h.expires_at > now()
        ), 0)
      - coalesce((
          select sum(oi.quantity) from public.order_items oi
          join public.orders o on o.id = oi.order_id
          where oi.tier_id = t.id and o.status = 'paid'
        ), 0),
      0)
  ) order by t.sort_order, t.name), '[]'::jsonb)
  into v_tiers
  from public.ticket_tiers t
  where t.event_id = v_event.id;

  return jsonb_build_object(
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
    'tiers', v_tiers,
    'cap_blocked', v_committed >= coalesce(v_cap, 300000)
  );
end;
$$;

revoke all on function private.public_event(text, text) from public;
grant execute on function private.public_event(text, text) to anon, authenticated, service_role;

create or replace function public.public_event(p_slug text, p_key text default '')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.public_event(p_slug, p_key);
$$;

revoke all on function public.public_event(text, text) from public;
grant execute on function public.public_event(text, text) to anon, authenticated, service_role;
