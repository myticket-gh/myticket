-- 065/066. Keep organiser featured bookings and admin review on one featured_slots table.
-- 20261216000700 replaced the featured placement and status checks with the admin stub vocabulary.
-- This restores both vocabularies. Written here and not applied to any hosted database.

alter table public.featured_slots drop constraint if exists featured_slots_placement_chk;
alter table public.featured_slots
  add constraint featured_slots_placement_chk
  check (
    placement is null
    or placement in ('accra_homepage', 'category_top', 'all_cities', 'discover', 'category')
  );

alter table public.featured_slots drop constraint if exists featured_slots_status_chk;
alter table public.featured_slots
  add constraint featured_slots_status_chk
  check (
    status in (
      'pending_payment',
      'waiting_review',
      'scheduled',
      'active',
      'ended',
      'refused',
      'refunded',
      'review',
      'approved'
    )
  );

alter table public.featured_slots
  alter column status set default 'pending_payment',
  alter column placement set default 'accra_homepage';

create or replace function private.featured_placement_key(p_placement text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_placement
    when 'discover' then 'accra_homepage'
    when 'category' then 'category_top'
    else p_placement
  end;
$$;

create or replace function private.featured_occupies(p_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_status in ('pending_payment', 'waiting_review', 'scheduled', 'active', 'review', 'approved');
$$;

create or replace function private.featured_daily_rate(p_placement text)
returns int
language sql
immutable
set search_path = public
as $$
  select case private.featured_placement_key(p_placement)
    when 'accra_homepage' then 10000
    when 'category_top' then 4000
    when 'all_cities' then 25000
    else null
  end;
$$;

create or replace function private.featured_day_used(
  p_day date,
  p_placement text,
  p_city text,
  p_category text,
  p_ignore uuid default null
)
returns int
language plpgsql
stable
set search_path = public
as $$
declare
  v_city text := coalesce(nullif(p_city, ''), 'accra');
  v_placement text := private.featured_placement_key(p_placement);
  v_used int := 0;
begin
  if v_placement = 'all_cities' then
    select count(*)::int into v_used
      from public.featured_slots s
     where private.featured_occupies(s.status)
       and private.featured_placement_key(s.placement) = 'all_cities'
       and p_day between coalesce(s.start_date, s.starts_on) and coalesce(s.end_date, s.ends_on)
       and (p_ignore is null or s.id <> p_ignore);
    return v_used;
  end if;

  if v_placement = 'category_top' then
    select count(*)::int into v_used
      from public.featured_slots s
     where private.featured_occupies(s.status)
       and private.featured_placement_key(s.placement) = 'category_top'
       and s.city = v_city
       and coalesce(s.category, '') = coalesce(p_category, '')
       and p_day between coalesce(s.start_date, s.starts_on) and coalesce(s.end_date, s.ends_on)
       and (p_ignore is null or s.id <> p_ignore);
    return v_used;
  end if;

  select count(*)::int into v_used
    from public.featured_slots s
   where private.featured_occupies(s.status)
     and p_day between coalesce(s.start_date, s.starts_on) and coalesce(s.end_date, s.ends_on)
     and (p_ignore is null or s.id <> p_ignore)
     and (
       (private.featured_placement_key(s.placement) = 'accra_homepage' and s.city = 'accra')
       or private.featured_placement_key(s.placement) = 'all_cities'
     );
  return v_used;
end;
$$;

create or replace function private.featured_city_row_used(
  p_day date,
  p_city text,
  p_ignore uuid default null
)
returns int
language sql
stable
set search_path = public
as $$
  select count(*)::int
    from public.featured_slots s
   where private.featured_occupies(s.status)
     and p_day between coalesce(s.start_date, s.starts_on) and coalesce(s.end_date, s.ends_on)
     and (p_ignore is null or s.id <> p_ignore)
     and (
       private.featured_placement_key(s.placement) = 'all_cities'
       or (private.featured_placement_key(s.placement) = 'accra_homepage' and s.city = p_city)
     );
$$;

create or replace function private.featured_slots_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate int;
  v_days int;
  v_total int;
begin
  if new.event_id is null then
    raise exception 'featured_event_required' using errcode = '23514';
  end if;

  new.placement := private.featured_placement_key(new.placement);
  if new.placement is null or private.featured_daily_rate(new.placement) is null then
    raise exception 'featured_placement' using errcode = '23514';
  end if;
  if new.placement = 'accra_homepage' then
    new.city := 'accra';
  end if;
  if new.city is null then
    new.city := 'accra';
  end if;

  new.start_date := coalesce(new.start_date, new.starts_on);
  new.end_date := coalesce(new.end_date, new.ends_on, new.start_date);
  if new.start_date is null or new.end_date is null or new.end_date < new.start_date then
    raise exception 'featured_dates' using errcode = '23514';
  end if;

  v_days := (new.end_date - new.start_date + 1);
  v_rate := private.featured_daily_rate(new.placement);
  new.days_count := v_days;
  new.daily_rate_pesewas := v_rate;
  new.subtotal_pesewas := v_rate * v_days;
  v_total := private.featured_gross_up(new.subtotal_pesewas);
  new.total_pesewas := v_total;
  new.payment_fee_pesewas := v_total - new.subtotal_pesewas;
  new.starts_on := new.start_date;
  new.ends_on := new.end_date;
  new.days := v_days;
  new.price_pesewas := new.subtotal_pesewas;
  new.updated_at := pg_catalog.now();
  if new.views_count is null then
    new.views_count := 0;
  end if;
  if new.status is null then
    new.status := 'pending_payment';
  end if;
  if new.receipt_code is null then
    new.receipt_code := private.featured_new_receipt();
  end if;
  if new.paystack_reference is null then
    new.paystack_reference := 'ft_' || replace(coalesce(new.id, gen_random_uuid())::text, '-', '');
  end if;
  if new.organizer_id is null then
    select e.organizer_id into new.organizer_id
      from public.events e
     where e.id = new.event_id;
  end if;

  if tg_op = 'INSERT' or (
    private.featured_occupies(new.status)
    and (
      old.status is distinct from new.status
      or old.start_date is distinct from new.start_date
      or old.end_date is distinct from new.end_date
      or old.placement is distinct from new.placement
      or old.city is distinct from new.city
      or old.category is distinct from new.category
    )
  ) then
    perform pg_advisory_xact_lock(88165001);
    if private.featured_occupies(new.status)
       and not private.featured_run_fits(new.placement, new.city, new.category, new.start_date, new.end_date, new.id) then
      raise exception 'featured_full' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.admin_list_featured()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'review_count', (
      select count(*) from public.featured_slots where status in ('review', 'waiting_review')
    ),
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', s.id,
        'event_id', s.event_id,
        'title', e.title,
        'placement', s.placement,
        'city', s.city,
        'category', s.category,
        'starts_on', coalesce(s.starts_on, s.start_date),
        'price_pesewas', coalesce(s.price_pesewas, s.subtotal_pesewas),
        'status', s.status
      ) order by coalesce(s.starts_on, s.start_date) nulls last, s.created_at)
      from public.featured_slots s
      left join public.events e on e.id = s.event_id
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_decide_featured(p_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  if p_decision not in ('approve', 'refuse') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_decision');
  end if;
  if p_decision = 'refuse' and pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason, ''))) = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  update public.featured_slots
  set status = case when p_decision = 'approve' then 'approved' else 'refused' end,
      review_reason = nullif(pg_catalog.btrim(coalesce(p_reason, '')), ''),
      refusal_reason = case
        when p_decision = 'refuse' then nullif(pg_catalog.btrim(coalesce(p_reason, '')), '')
        else refusal_reason
      end,
      reviewed_at = pg_catalog.now(),
      reviewed_by = (select private.current_profile_id())
  where id = p_id and status in ('review', 'waiting_review');
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit('featured.' || p_decision, p_id::text, pg_catalog.jsonb_build_object('reason', p_reason));
  return pg_catalog.jsonb_build_object('ok', true, 'refund_fees', false);
end;
$fn$;

revoke all on function public.admin_list_featured() from public, anon;
revoke all on function public.admin_decide_featured(uuid, text, text) from public, anon;
grant execute on function public.admin_list_featured() to authenticated;
grant execute on function public.admin_decide_featured(uuid, text, text) to authenticated;

revoke all on function private.featured_placement_key(text) from public, anon, authenticated;
