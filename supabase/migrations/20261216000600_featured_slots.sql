-- 065 Get featured. Written here and not applied to any hosted database.
-- Extends the stub public.featured_slots. Capacity is 3 a day (D-83, D-84).
-- all_cities counts toward each city's 3 homepage spots. Payment fee is the 1.95% gross-up (D-81).

alter table public.featured_slots
  add column if not exists placement text,
  add column if not exists city text,
  add column if not exists category text,
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists days_count int,
  add column if not exists daily_rate_pesewas int,
  add column if not exists subtotal_pesewas int,
  add column if not exists payment_fee_pesewas int,
  add column if not exists total_pesewas int,
  add column if not exists status text,
  add column if not exists refusal_reason text,
  add column if not exists receipt_code text,
  add column if not exists payment_method_label text,
  add column if not exists paystack_reference text,
  add column if not exists views_count int,
  add column if not exists paid_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists updated_at timestamptz,
  add column if not exists idempotency_key text;

update public.featured_slots
   set placement = coalesce(placement, 'accra_homepage'),
       city = coalesce(city, 'accra'),
       start_date = coalesce(start_date, (created_at at time zone 'Africa/Accra')::date),
       end_date = coalesce(end_date, (created_at at time zone 'Africa/Accra')::date),
       days_count = coalesce(days_count, 1),
       daily_rate_pesewas = coalesce(daily_rate_pesewas, 10000),
       subtotal_pesewas = coalesce(subtotal_pesewas, 10000),
       payment_fee_pesewas = coalesce(payment_fee_pesewas, 199),
       total_pesewas = coalesce(total_pesewas, 10199),
       status = coalesce(status, 'ended'),
       views_count = coalesce(views_count, 0),
       updated_at = coalesce(updated_at, created_at, pg_catalog.now())
 where placement is null
    or status is null;

alter table public.featured_slots
  alter column placement set default 'accra_homepage',
  alter column city set default 'accra',
  alter column days_count set default 1,
  alter column daily_rate_pesewas set default 10000,
  alter column subtotal_pesewas set default 0,
  alter column payment_fee_pesewas set default 0,
  alter column total_pesewas set default 0,
  alter column status set default 'pending_payment',
  alter column views_count set default 0,
  alter column updated_at set default pg_catalog.now();

alter table public.featured_slots
  alter column placement set not null,
  alter column city set not null,
  alter column start_date set not null,
  alter column end_date set not null,
  alter column days_count set not null,
  alter column daily_rate_pesewas set not null,
  alter column subtotal_pesewas set not null,
  alter column payment_fee_pesewas set not null,
  alter column total_pesewas set not null,
  alter column status set not null,
  alter column views_count set not null,
  alter column updated_at set not null;

alter table public.featured_slots drop constraint if exists featured_slots_placement_chk;
alter table public.featured_slots
  add constraint featured_slots_placement_chk
  check (placement in ('accra_homepage', 'category_top', 'all_cities'));

alter table public.featured_slots drop constraint if exists featured_slots_city_chk;
alter table public.featured_slots
  add constraint featured_slots_city_chk
  check (city in ('accra', 'kumasi', 'tema', 'takoradi'));

alter table public.featured_slots drop constraint if exists featured_slots_status_chk;
alter table public.featured_slots
  add constraint featured_slots_status_chk
  check (status in ('pending_payment', 'waiting_review', 'scheduled', 'active', 'ended', 'refused', 'refunded'));

alter table public.featured_slots drop constraint if exists featured_slots_dates_chk;
alter table public.featured_slots
  add constraint featured_slots_dates_chk
  check (end_date >= start_date and days_count = (end_date - start_date + 1));

alter table public.featured_slots drop constraint if exists featured_slots_money_chk;
alter table public.featured_slots
  add constraint featured_slots_money_chk
  check (
    daily_rate_pesewas >= 0
    and subtotal_pesewas >= 0
    and payment_fee_pesewas >= 0
    and total_pesewas = subtotal_pesewas + payment_fee_pesewas
  );

alter table public.featured_slots drop constraint if exists featured_slots_receipt_chk;
alter table public.featured_slots
  add constraint featured_slots_receipt_chk
  check (receipt_code is null or receipt_code ~ '^FT-[A-Z0-9]{4}$');

create unique index if not exists featured_slots_receipt_code_key
  on public.featured_slots (receipt_code)
  where receipt_code is not null;

create unique index if not exists featured_slots_paystack_reference_key
  on public.featured_slots (paystack_reference)
  where paystack_reference is not null;

create unique index if not exists featured_slots_idempotency_key
  on public.featured_slots (idempotency_key)
  where idempotency_key is not null;

create index if not exists featured_slots_event_id_idx
  on public.featured_slots (event_id);

create index if not exists featured_slots_run_idx
  on public.featured_slots (placement, city, start_date, end_date, status);

create or replace function private.featured_occupies(p_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_status in ('pending_payment', 'waiting_review', 'scheduled', 'active');
$$;

create or replace function private.featured_daily_rate(p_placement text)
returns int
language sql
immutable
set search_path = public
as $$
  select case p_placement
    when 'accra_homepage' then 10000
    when 'category_top' then 4000
    when 'all_cities' then 25000
    else null
  end;
$$;

create or replace function private.featured_gross_up(p_subtotal int)
returns int
language sql
immutable
set search_path = public
as $$
  select case
    when p_subtotal is null or p_subtotal <= 0 then 0
    else (((p_subtotal::bigint * 10000) + 4902) / 9805)::int
  end;
$$;

create or replace function private.featured_cities()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['accra', 'kumasi', 'tema', 'takoradi']::text[];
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
  v_used int := 0;
begin
  if p_placement = 'all_cities' then
    select count(*)::int into v_used
      from public.featured_slots s
     where private.featured_occupies(s.status)
       and s.placement = 'all_cities'
       and p_day between s.start_date and s.end_date
       and (p_ignore is null or s.id <> p_ignore);
    return v_used;
  end if;

  if p_placement = 'category_top' then
    select count(*)::int into v_used
      from public.featured_slots s
     where private.featured_occupies(s.status)
       and s.placement = 'category_top'
       and s.city = v_city
       and coalesce(s.category, '') = coalesce(p_category, '')
       and p_day between s.start_date and s.end_date
       and (p_ignore is null or s.id <> p_ignore);
    return v_used;
  end if;

  -- Accra homepage: homepage slots plus all-4-cities slots (D-83).
  select count(*)::int into v_used
    from public.featured_slots s
   where private.featured_occupies(s.status)
     and p_day between s.start_date and s.end_date
     and (p_ignore is null or s.id <> p_ignore)
     and (
       (s.placement = 'accra_homepage' and s.city = 'accra')
       or s.placement = 'all_cities'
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
     and p_day between s.start_date and s.end_date
     and (p_ignore is null or s.id <> p_ignore)
     and (
       s.placement = 'all_cities'
       or (s.placement = 'accra_homepage' and s.city = p_city)
     );
$$;

create or replace function private.featured_run_fits(
  p_placement text,
  p_city text,
  p_category text,
  p_start date,
  p_end date,
  p_ignore uuid default null
)
returns boolean
language plpgsql
stable
set search_path = public
as $$
declare
  v_day date;
  v_city text;
begin
  if p_start is null or p_end is null or p_end < p_start then
    return false;
  end if;
  v_day := p_start;
  while v_day <= p_end loop
    if private.featured_day_used(v_day, p_placement, p_city, p_category, p_ignore) >= 3 then
      return false;
    end if;
    if p_placement = 'all_cities' then
      foreach v_city in array private.featured_cities() loop
        if private.featured_city_row_used(v_day, v_city, p_ignore) >= 3 then
          return false;
        end if;
      end loop;
    end if;
    v_day := v_day + 1;
  end loop;
  return true;
end;
$$;

create or replace function private.featured_new_receipt()
returns text
language plpgsql
set search_path = public
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := 'FT-';
    for i in 1..4 loop
      code := code || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.featured_slots where receipt_code = code);
  end loop;
  return code;
end;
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
  if new.placement is null or private.featured_daily_rate(new.placement) is null then
    raise exception 'featured_placement' using errcode = '23514';
  end if;
  if new.placement = 'accra_homepage' then
    new.city := 'accra';
  end if;
  if new.city is null then
    new.city := 'accra';
  end if;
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

drop trigger if exists featured_slots_guard on public.featured_slots;
create trigger featured_slots_guard
  before insert or update on public.featured_slots
  for each row execute function private.featured_slots_guard();

create or replace function public.featured_day_availability(
  p_placement text,
  p_city text,
  p_category text,
  p_month_start date,
  p_month_end date
)
returns table(day date, remaining int, capacity int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_day date;
  v_used int;
  v_city text;
  v_left int;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_month_start is null or p_month_end is null or p_month_end < p_month_start then
    raise exception 'featured_dates' using errcode = '23514';
  end if;
  v_day := p_month_start;
  while v_day <= p_month_end loop
    v_used := private.featured_day_used(v_day, p_placement, p_city, p_category, null);
    v_left := greatest(0, 3 - v_used);
    if p_placement = 'all_cities' then
      foreach v_city in array private.featured_cities() loop
        v_left := least(v_left, greatest(0, 3 - private.featured_city_row_used(v_day, v_city, null)));
      end loop;
    end if;
    day := v_day;
    remaining := v_left;
    capacity := 3;
    return next;
    v_day := v_day + 1;
  end loop;
end;
$$;

create or replace function public.create_featured_booking(
  p_event_id uuid,
  p_placement text,
  p_city text,
  p_category text,
  p_start date,
  p_end date,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_row public.featured_slots%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;
  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null or v_org not in (select private.organizer_ids_for_profile()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_idempotency_key is not null then
    select * into v_row
      from public.featured_slots
     where idempotency_key = p_idempotency_key
       and event_id = p_event_id;
    if found then
      return jsonb_build_object(
        'ok', true,
        'replay', true,
        'id', v_row.id,
        'receipt_code', v_row.receipt_code,
        'paystack_reference', v_row.paystack_reference,
        'total_pesewas', v_row.total_pesewas,
        'status', v_row.status
      );
    end if;
  end if;

  insert into public.featured_slots (
    event_id, placement, city, category, start_date, end_date, status, idempotency_key
  ) values (
    p_event_id, p_placement, coalesce(nullif(p_city, ''), 'accra'), p_category, p_start, p_end, 'pending_payment', p_idempotency_key
  )
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'replay', false,
    'id', v_row.id,
    'receipt_code', v_row.receipt_code,
    'paystack_reference', v_row.paystack_reference,
    'subtotal_pesewas', v_row.subtotal_pesewas,
    'payment_fee_pesewas', v_row.payment_fee_pesewas,
    'total_pesewas', v_row.total_pesewas,
    'status', v_row.status
  );
exception
  when check_violation then
    if sqlerrm like '%featured_full%' then
      return jsonb_build_object('ok', false, 'error', 'featured_full');
    end if;
    if sqlerrm like '%featured_dates%' then
      return jsonb_build_object('ok', false, 'error', 'featured_dates');
    end if;
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
end;
$$;

create or replace function public.mark_featured_paid(
  p_reference text,
  p_amount int,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.featured_slots%rowtype;
begin
  select * into v_row from public.featured_slots where paystack_reference = p_reference for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.status <> 'pending_payment' then
    return jsonb_build_object('ok', true, 'result', 'duplicate_noop', 'receipt_code', v_row.receipt_code);
  end if;
  if p_currency is distinct from 'GHS' or p_amount is distinct from v_row.total_pesewas then
    return jsonb_build_object('ok', false, 'error', 'amount_mismatch', 'receipt_code', v_row.receipt_code);
  end if;
  perform pg_advisory_xact_lock(88165001);
  if not private.featured_run_fits(v_row.placement, v_row.city, v_row.category, v_row.start_date, v_row.end_date, v_row.id) then
    update public.featured_slots
       set status = 'refunded', updated_at = pg_catalog.now()
     where id = v_row.id;
    return jsonb_build_object('ok', false, 'error', 'featured_full', 'receipt_code', v_row.receipt_code);
  end if;
  update public.featured_slots
     set status = 'waiting_review',
         paid_at = pg_catalog.now(),
         payment_method_label = coalesce(payment_method_label, 'MTN MoMo'),
         updated_at = pg_catalog.now()
   where id = v_row.id
   returning * into v_row;
  return jsonb_build_object('ok', true, 'result', 'waiting_review', 'receipt_code', v_row.receipt_code);
end;
$$;

alter table public.featured_slots enable row level security;

revoke all on table public.featured_slots from public, anon, authenticated, service_role;
grant select, insert on table public.featured_slots to authenticated;
grant select, insert, update, delete on table public.featured_slots to service_role;

drop policy if exists "featured_slots_select_member" on public.featured_slots;
drop policy if exists featured_slots_select_member on public.featured_slots;
drop policy if exists featured_slots_insert_member on public.featured_slots;

create policy featured_slots_select_member on public.featured_slots
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = featured_slots.event_id
        and (
          e.organizer_id in (select private.organizer_ids_for_profile())
          or public.is_platform_admin()
        )
    )
  );

create policy featured_slots_insert_member on public.featured_slots
  for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = featured_slots.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

revoke all on function private.featured_occupies(text) from public, anon, authenticated;
revoke all on function private.featured_daily_rate(text) from public, anon, authenticated;
revoke all on function private.featured_gross_up(int) from public, anon, authenticated;
revoke all on function private.featured_cities() from public, anon, authenticated;
revoke all on function private.featured_day_used(date, text, text, text, uuid) from public, anon, authenticated;
revoke all on function private.featured_city_row_used(date, text, uuid) from public, anon, authenticated;
revoke all on function private.featured_run_fits(text, text, text, date, date, uuid) from public, anon, authenticated;
revoke all on function private.featured_new_receipt() from public, anon, authenticated;
revoke all on function private.featured_slots_guard() from public, anon, authenticated;

revoke execute on function public.featured_day_availability(text, text, text, date, date) from anon, public;
revoke execute on function public.create_featured_booking(uuid, text, text, text, date, date, text) from anon, public;
revoke execute on function public.mark_featured_paid(text, int, text) from anon, public, authenticated;

grant execute on function public.featured_day_availability(text, text, text, date, date) to authenticated, service_role;
grant execute on function public.create_featured_booking(uuid, text, text, text, date, date, text) to authenticated, service_role;
grant execute on function public.mark_featured_paid(text, int, text) to service_role;

comment on table public.featured_slots is
  'Paid Featured placements. 3 slots a day. all_cities counts toward each city homepage cap. Organiser members only.';
