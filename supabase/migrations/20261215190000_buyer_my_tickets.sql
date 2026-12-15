-- Buyer list, receipt, and free-registration cancel.
-- Written for review. This batch does not apply it to a hosted database.
-- Tickets stay unreadable to the signed-in role. These functions return no
-- ciphertext, full phone number, or email.

create or replace function private.buyer_context()
returns table (profile_id uuid, email text, phone9 text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return;
  end if;
  return query
  select p.id,
         nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(u.email, ''))), ''),
         case
           when pg_catalog.length(pg_catalog.regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 9
             then pg_catalog.right(pg_catalog.regexp_replace(p.phone, '\D', '', 'g'), 9)
           else null
         end
    from auth.users u
    left join public.profiles p on p.user_id = u.id
   where u.id = v_uid;
end;
$fn$;

create or replace function private.buyer_owns_order(p_order_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_email text;
  v_phone9 text;
begin
  select c.profile_id, c.email, c.phone9 into v_profile, v_email, v_phone9
    from private.buyer_context() c;
  if v_profile is null and v_email is null and v_phone9 is null then
    return false;
  end if;
  return exists (
    select 1
      from public.orders o
     where o.id = p_order_id
       and (
         (v_profile is not null and o.buyer_profile_id = v_profile)
         or (v_profile is not null and exists (
           select 1 from public.tickets t
            where t.order_id = o.id and t.buyer_profile_id = v_profile
         ))
         or (v_email is not null and pg_catalog.lower(coalesce(o.buyer_email, '')) = v_email)
         or (
           v_phone9 is not null
           and pg_catalog.length(pg_catalog.regexp_replace(coalesce(o.buyer_phone, ''), '\D', '', 'g')) >= 9
           and pg_catalog.right(pg_catalog.regexp_replace(o.buyer_phone, '\D', '', 'g'), 9) = v_phone9
         )
       )
  );
end;
$fn$;

create or replace function private.order_id_for_reference(p_reference text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_free uuid;
begin
  if p_reference is null or pg_catalog.length(p_reference) < 4 or pg_catalog.length(p_reference) > 80 then
    return null;
  end if;
  select o.id into v_id
    from public.orders o
    join public.payments p on p.order_id = o.id
   where p.reference = p_reference
   limit 1;
  if v_id is not null then
    return v_id;
  end if;
  if p_reference ~ '^free_[0-9a-fA-F-]{36}$' then
    v_free := substring(p_reference from 6)::uuid;
    select o.id into v_id from public.orders o where o.id = v_free;
  end if;
  return v_id;
end;
$fn$;

create or replace function private.buyer_my_tickets()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_email text;
  v_phone9 text;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;
  select c.profile_id, c.email, c.phone9 into v_profile, v_email, v_phone9
    from private.buyer_context() c;

  if v_profile is not null then
    update public.orders o
       set buyer_profile_id = v_profile
     where o.buyer_profile_id is null
       and (
         (v_email is not null and pg_catalog.lower(coalesce(o.buyer_email, '')) = v_email)
         or (
           v_phone9 is not null
           and pg_catalog.length(pg_catalog.regexp_replace(coalesce(o.buyer_phone, ''), '\D', '', 'g')) >= 9
           and pg_catalog.right(pg_catalog.regexp_replace(o.buyer_phone, '\D', '', 'g'), 9) = v_phone9
         )
       );
  end if;

  return coalesce((
    select pg_catalog.jsonb_agg(item.payload order by item.starts_at desc nulls last)
      from (
        select pg_catalog.jsonb_build_object(
          'order_id', o.id,
          'reference', coalesce(pay.reference, 'free_' || o.id::text),
          'title', e.title,
          'venue', coalesce(e.venue_name, ''),
          'starts_at', e.starts_at,
          'ends_at', e.ends_at,
          'event_status', e.status::text,
          'order_status', o.status,
          'outcome', o.outcome,
          'quantity', coalesce((select sum(i.quantity)::int from public.order_items i where i.order_id = o.id), 0),
          'tier_name', coalesce((
            select t.name from public.order_items i
              join public.ticket_tiers t on t.id = i.tier_id
             where i.order_id = o.id
             order by i.created_at
             limit 1
          ), 'Ticket'),
          'buyer_total_pesewas', o.buyer_total_pesewas,
          'ticket_pesewas', o.ticket_pesewas,
          'booking_fee_pesewas', o.booking_fee_pesewas,
          'payment_fee_pesewas', o.payment_fee_pesewas,
          'unit_price_pesewas', coalesce((
            select i.unit_price_pesewas from public.order_items i
             where i.order_id = o.id order by i.created_at limit 1
          ), 0),
          'admits_count', coalesce((
            select i.admits_count from public.order_items i
             where i.order_id = o.id order by i.created_at limit 1
          ), 1),
          'line_count', coalesce((select count(*)::int from public.order_items i where i.order_id = o.id), 0),
          'phone_last4', case
            when pg_catalog.length(pg_catalog.regexp_replace(coalesce(o.buyer_phone, ''), '\D', '', 'g')) >= 4
              then pg_catalog.right(pg_catalog.regexp_replace(o.buyer_phone, '\D', '', 'g'), 4)
            else null
          end,
          'channel', pay.channel,
          'network', pay.network,
          'paystack_reference', pay.reference,
          'organiser', org.display_name,
          'paid_at', coalesce(pay.verified_at, o.created_at),
          'all_voided', (
            exists (select 1 from public.tickets t where t.order_id = o.id)
            and not exists (select 1 from public.tickets t where t.order_id = o.id and t.voided_at is null)
          )
        ) as payload,
        e.starts_at
          from public.orders o
          join public.events e on e.id = o.event_id
          join public.organizers org on org.id = o.organizer_id
          left join lateral (
            select p.reference, p.channel, p.network, p.verified_at
              from public.payments p
             where p.order_id = o.id and p.status = 'verified'
             order by p.verified_at desc nulls last
             limit 1
          ) pay on true
         where o.status in ('paid', 'refunded')
           and private.buyer_owns_order(o.id)
      ) item
  ), '[]'::jsonb);
end;
$fn$;

create or replace function private.buyer_receipt(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_row jsonb;
begin
  v_id := private.order_id_for_reference(p_reference);
  if v_id is null or not private.buyer_owns_order(v_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select item into v_row
    from pg_catalog.jsonb_array_elements(private.buyer_my_tickets()) item
   where item->>'order_id' = v_id::text
   limit 1;
  if v_row is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return pg_catalog.jsonb_build_object('ok', true) || v_row;
end;
$fn$;

create or replace function private.cancel_free_registration(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_total int;
  v_status text;
  v_starts timestamptz;
  v_open int;
  v_any int;
begin
  v_id := private.order_id_for_reference(p_reference);
  if v_id is null or not private.buyer_owns_order(v_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  perform 1 from public.orders where id = v_id for update;

  select o.buyer_total_pesewas, o.status, e.starts_at
    into v_total, v_status, v_starts
    from public.orders o
    left join public.events e on e.id = o.event_id
   where o.id = v_id;

  if v_status is distinct from 'paid' or coalesce(v_total, 1) <> 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_free');
  end if;

  select count(*)::int,
         (count(*) filter (where t.voided_at is null))::int
    into v_any, v_open
    from public.tickets t
   where t.order_id = v_id;

  if v_any > 0 and v_open = 0 then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true);
  end if;
  if v_starts is not null and v_starts <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_late');
  end if;
  if v_any = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_issued');
  end if;

  update public.tickets
     set voided_at = pg_catalog.now(),
         revocation = revocation + 1
   where order_id = v_id
     and voided_at is null;

  return pg_catalog.jsonb_build_object('ok', true, 'replay', false);
end;
$fn$;

create or replace function public.buyer_my_tickets()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.buyer_my_tickets();
$$;

create or replace function public.buyer_receipt(p_reference text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.buyer_receipt(p_reference);
$$;

create or replace function public.cancel_free_registration(p_reference text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.cancel_free_registration(p_reference);
$$;

revoke all on function private.buyer_context() from public, anon, authenticated;
revoke all on function private.buyer_owns_order(uuid) from public, anon, authenticated;
revoke all on function private.order_id_for_reference(text) from public, anon, authenticated;
revoke all on function private.buyer_my_tickets() from public, anon, authenticated;
revoke all on function private.buyer_receipt(text) from public, anon, authenticated;
revoke all on function private.cancel_free_registration(text) from public, anon, authenticated;

revoke all on function public.buyer_my_tickets() from public, anon;
revoke all on function public.buyer_receipt(text) from public, anon;
revoke all on function public.cancel_free_registration(text) from public, anon;

grant execute on function public.buyer_my_tickets() to authenticated, service_role;
grant execute on function public.buyer_receipt(text) to authenticated, service_role;
grant execute on function public.cancel_free_registration(text) to authenticated, service_role;
