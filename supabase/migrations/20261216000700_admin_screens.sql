-- 066 Admin screens. Extends existing admin, verification, featured, refund, debt, and audit tables.
-- Compatible with the featured_slots stub on build/001-foundations.
-- Does not apply to staging or prod from this build. PAYOUT_RELEASE_ENABLED stays off.

-- Verification review fields on the existing table.
alter table public.organizer_verifications
  add column if not exists status text not null default 'waiting',
  add column if not exists ghana_card_name text,
  add column if not exists momo_account_name text,
  add column if not exists phone_masked text,
  add column if not exists submitted_at timestamptz,
  add column if not exists review_note text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id),
  add column if not exists name_mismatch boolean not null default false,
  add column if not exists recipient_saved boolean not null default false;

alter table public.organizer_verifications drop constraint if exists organizer_verifications_status_chk;
alter table public.organizer_verifications
  add constraint organizer_verifications_status_chk
  check (status in ('waiting', 'needs_fix', 'verified', 'refused'));

-- Featured slot columns. Stub rows keep working because every new column is nullable or defaulted.
alter table public.featured_slots
  add column if not exists organizer_id uuid references public.organizers (id),
  add column if not exists placement text,
  add column if not exists city text,
  add column if not exists category text,
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists days int,
  add column if not exists price_pesewas int,
  add column if not exists paid_pesewas int,
  add column if not exists status text not null default 'review',
  add column if not exists review_reason text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id),
  add column if not exists checks jsonb not null default '{}'::jsonb;

alter table public.featured_slots drop constraint if exists featured_slots_status_chk;
alter table public.featured_slots
  add constraint featured_slots_status_chk
  check (status in ('review', 'approved', 'refused', 'ended'));

alter table public.featured_slots drop constraint if exists featured_slots_placement_chk;
alter table public.featured_slots
  add constraint featured_slots_placement_chk
  check (placement is null or placement in ('discover', 'all_cities', 'category'));

create index if not exists featured_slots_status_idx on public.featured_slots (status, starts_on);
create index if not exists featured_slots_organizer_idx on public.featured_slots (organizer_id);

-- Debt list fields. Existing payout code still inserts organizer_id only.
alter table public.organizer_debts
  add column if not exists amount_pesewas int not null default 0,
  add column if not exists recovered_pesewas int not null default 0,
  add column if not exists held_pesewas int not null default 0,
  add column if not exists status text not null default 'open',
  add column if not exists reason text,
  add column if not exists event_title text,
  add column if not exists since_on date,
  add column if not exists freeze_on date,
  add column if not exists reminders text,
  add column if not exists sales_paused boolean not null default true;

alter table public.organizer_debts drop constraint if exists organizer_debts_status_chk;
alter table public.organizer_debts
  add constraint organizer_debts_status_chk
  check (status in ('open', 'frozen', 'paid_back'));

create table if not exists public.event_flags (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  reason text not null,
  check_found text,
  status text not null default 'open',
  payouts_held boolean not null default true,
  tickets_sold int not null default 0,
  created_at timestamptz not null default pg_catalog.now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id),
  constraint event_flags_status_chk check (status in ('open', 'dismissed', 'frozen')),
  constraint event_flags_reason_chk check (pg_catalog.char_length(pg_catalog.btrim(reason)) between 1 and 400)
);

create index if not exists event_flags_status_idx on public.event_flags (status, created_at desc);
create unique index if not exists event_flags_one_open
  on public.event_flags (event_id) where status = 'open';

create table if not exists public.refund_safety_stops (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  title text not null,
  detail text,
  taken_pesewas int not null default 0,
  taken_buyers int not null default 0,
  waiting_pesewas int not null default 0,
  waiting_buyers int not null default 0,
  would_owe_pesewas int not null default 0,
  paystack_balance_pesewas int not null default 0,
  status text not null default 'waiting',
  created_at timestamptz not null default pg_catalog.now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id),
  constraint refund_safety_stops_status_chk check (status in ('open', 'waiting', 'failed', 'closed', 'refund_rest', 'keep_waiting')),
  constraint refund_safety_stops_title_chk check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200)
);

create index if not exists refund_safety_stops_status_idx on public.refund_safety_stops (status, created_at desc);

create table if not exists public.user_blocks (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  blocked_by uuid not null references public.profiles (id),
  reason text,
  created_at timestamptz not null default pg_catalog.now(),
  lifted_at timestamptz
);

create table if not exists public.admin_staff (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default pg_catalog.now(),
  constraint admin_staff_role_chk check (role in ('owner', 'support'))
);

comment on table public.event_flags is
  'Automatic new-event flags (D-128). Event stays on sale; payouts held and Featured blocked until the owner looks.';
comment on table public.refund_safety_stops is
  'Refund safety stop (D-130). Covered refunds go at once; the rest waits for the owner. This table never sends a payout.';
comment on table public.user_blocks is
  'Owner blocks on a buyer or organiser account. Opening a user record is logged.';
comment on table public.admin_staff is
  'Admin staff. Only the owner role is active at launch (D-47). Support stays later.';

alter table public.event_flags enable row level security;
alter table public.refund_safety_stops enable row level security;
alter table public.user_blocks enable row level security;
alter table public.admin_staff enable row level security;

revoke all on table public.event_flags from public, anon, authenticated;
revoke all on table public.refund_safety_stops from public, anon, authenticated;
revoke all on table public.user_blocks from public, anon, authenticated;
revoke all on table public.admin_staff from public, anon, authenticated;

grant select on table public.event_flags to authenticated;
grant select on table public.refund_safety_stops to authenticated;
grant select on table public.user_blocks to authenticated;
grant select on table public.admin_staff to authenticated;

drop policy if exists event_flags_admin_select on public.event_flags;
create policy event_flags_admin_select on public.event_flags
  for select to authenticated
  using ((select private.is_platform_admin()));

drop policy if exists refund_safety_stops_admin_select on public.refund_safety_stops;
create policy refund_safety_stops_admin_select on public.refund_safety_stops
  for select to authenticated
  using ((select private.is_platform_admin()));

drop policy if exists user_blocks_admin_select on public.user_blocks;
create policy user_blocks_admin_select on public.user_blocks
  for select to authenticated
  using ((select private.is_platform_admin()));

drop policy if exists admin_staff_admin_select on public.admin_staff;
create policy admin_staff_admin_select on public.admin_staff
  for select to authenticated
  using ((select private.is_platform_admin()));

create or replace function private.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_allowlist a on a.profile_id = p.id
    where p.user_id = (select auth.uid())
      and p.is_platform_owner
  );
$$;

revoke all on function private.is_platform_owner() from public, anon;
grant execute on function private.is_platform_owner() to authenticated, service_role;

create or replace function private.admin_gate()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if not private.is_platform_admin() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'mfa_required');
  end if;
  if not private.is_platform_owner() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'owner_only');
  end if;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function private.admin_gate() from public, anon, authenticated;

create or replace function private.admin_audit(p_action text, p_resource text, p_metadata jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform private.audit_log_insert_svc(
    (select private.current_profile_id()),
    'user',
    p_action,
    p_resource,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$fn$;

revoke all on function private.admin_audit(text, text, jsonb) from public, anon, authenticated;

create or replace function public.admin_list_verifications(p_status text default 'waiting')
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
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'organizer_id', o.id,
        'slug', o.slug,
        'name', o.display_name,
        'owner_name', p.display_name,
        'status', v.status,
        'detail', case
          when v.name_mismatch then 'Name mismatch flagged'
          else 'Ghana Card + MoMo'
        end,
        'submitted_at', v.submitted_at,
        'ghana_card_name', v.ghana_card_name,
        'momo_account_name', v.momo_account_name,
        'phone_masked', v.phone_masked,
        'name_matches', coalesce(v.name_matches, not v.name_mismatch),
        'recipient_saved', v.recipient_saved
      ) order by v.submitted_at desc nulls last)
      from public.organizer_verifications v
      join public.organizers o on o.id = v.organizer_id
      join public.profiles p on p.id = o.owner_profile_id
      where p_status is null or v.status = p_status
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_decide_verification(p_organizer_id uuid, p_decision text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_status text;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  if p_decision not in ('approve', 'needs_fix', 'refuse') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_decision');
  end if;
  v_status := case p_decision
    when 'approve' then 'verified'
    when 'needs_fix' then 'needs_fix'
    else 'refused'
  end;
  update public.organizer_verifications
  set status = v_status,
      review_note = nullif(pg_catalog.btrim(coalesce(p_note, '')), ''),
      reviewed_at = pg_catalog.now(),
      reviewed_by = (select private.current_profile_id()),
      ghana_card_verified_at = case when p_decision = 'approve' then pg_catalog.now() else ghana_card_verified_at end
  where organizer_id = p_organizer_id;
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit(
    'verification.' || p_decision,
    p_organizer_id::text,
    pg_catalog.jsonb_build_object('note', p_note)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'status', v_status);
end;
$fn$;

create or replace function public.admin_list_flagged_events()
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
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', f.id,
        'event_id', f.event_id,
        'title', e.title,
        'reason', f.reason,
        'check_found', f.check_found,
        'tickets_sold', f.tickets_sold,
        'payouts_held', f.payouts_held,
        'created_at', f.created_at
      ) order by f.created_at desc)
      from public.event_flags f
      join public.events e on e.id = f.event_id
      where f.status = 'open'
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_decide_flag(p_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_flag public.event_flags%rowtype;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  if p_decision not in ('dismiss', 'freeze') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_decision');
  end if;
  select * into v_flag from public.event_flags where id = p_id and status = 'open' for update;
  if v_flag.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.event_flags
  set status = case when p_decision = 'dismiss' then 'dismissed' else 'frozen' end,
      payouts_held = case when p_decision = 'dismiss' then false else true end,
      decided_at = pg_catalog.now(),
      decided_by = (select private.current_profile_id())
  where id = p_id;
  if p_decision = 'freeze' and not exists (
    select 1 from public.payout_freezes f
    where f.event_id = v_flag.event_id and f.lifted_at is null
  ) then
    insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by)
    values (
      v_flag.organizer_id,
      v_flag.event_id,
      'Owner froze a flagged event',
      (select private.current_profile_id())
    );
  end if;
  perform private.admin_audit('flag.' || p_decision, p_id::text, pg_catalog.jsonb_build_object('event_id', v_flag.event_id));
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.admin_list_refund_stops(p_status text default 'waiting')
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
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', s.id,
        'title', s.title,
        'detail', s.detail,
        'taken_pesewas', s.taken_pesewas,
        'taken_buyers', s.taken_buyers,
        'waiting_pesewas', s.waiting_pesewas,
        'waiting_buyers', s.waiting_buyers,
        'would_owe_pesewas', s.would_owe_pesewas,
        'paystack_balance_pesewas', s.paystack_balance_pesewas,
        'status', s.status
      ) order by s.created_at desc)
      from public.refund_safety_stops s
      where p_status is null
         or s.status = p_status
         or (p_status = 'waiting' and s.status = 'keep_waiting')
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_decide_refund_stop(p_id uuid, p_decision text)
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
  if p_decision not in ('refund_rest', 'keep_waiting') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_decision');
  end if;
  -- Records the owner decision only. Does not send a Transfer or turn payouts on.
  update public.refund_safety_stops
  set status = p_decision,
      decided_at = pg_catalog.now(),
      decided_by = (select private.current_profile_id())
  where id = p_id and status in ('waiting', 'keep_waiting');
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit('refund_stop.' || p_decision, p_id::text, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true, 'payout_release', false);
end;
$fn$;

create or replace function public.admin_search_users(p_query text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_q text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_query, '')));
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'profile_id', p.id,
        'name', p.display_name,
        'role', p.role,
        'phone_masked', case
          when p.phone is null then null
          else pg_catalog.regexp_replace(p.phone, '(\d{3})\d+(\d{3})$', '\1 ••• \2')
        end,
        'blocked', exists (
          select 1 from public.user_blocks b
          where b.profile_id = p.id and b.lifted_at is null
        )
      ) order by p.display_name)
      from public.profiles p
      where v_q = ''
         or pg_catalog.lower(coalesce(p.display_name, '')) like '%' || v_q || '%'
         or pg_catalog.lower(coalesce(p.phone, '')) like '%' || v_q || '%'
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_open_user(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_profile public.profiles%rowtype;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  select * into v_profile from public.profiles where id = p_profile_id;
  if v_profile.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit('user.open', p_profile_id::text, pg_catalog.jsonb_build_object('privacy', true));
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'profile_id', v_profile.id,
    'name', v_profile.display_name,
    'phone', v_profile.phone,
    'role', v_profile.role
  );
end;
$fn$;

create or replace function public.admin_block_user(p_profile_id uuid, p_reason text default null)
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
  insert into public.user_blocks (profile_id, blocked_by, reason)
  values (p_profile_id, (select private.current_profile_id()), nullif(pg_catalog.btrim(coalesce(p_reason, '')), ''))
  on conflict (profile_id) do update
    set blocked_by = excluded.blocked_by,
        reason = excluded.reason,
        created_at = pg_catalog.now(),
        lifted_at = null;
  perform private.admin_audit('user.block', p_profile_id::text, pg_catalog.jsonb_build_object('reason', p_reason));
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.admin_list_audit(p_limit int default 50)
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
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', a.id,
        'action', a.action,
        'resource', a.resource,
        'actor_type', a.actor_type,
        'metadata', a.metadata,
        'created_at', a.created_at
      ) order by a.created_at desc)
      from (
        select * from public.audit_log
        order by created_at desc
        limit greatest(1, least(coalesce(p_limit, 50), 200))
      ) a
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_list_staff()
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
    'support_enabled', false,
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'profile_id', p.id,
        'name', coalesce(p.display_name, 'Owner'),
        'role', 'owner'
      ))
      from public.profiles p
      where p.is_platform_owner
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_add_staff(p_profile_id uuid)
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
  perform p_profile_id;
  return pg_catalog.jsonb_build_object('ok', false, 'error', 'support_later');
end;
$fn$;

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
    'review_count', (select count(*) from public.featured_slots where status = 'review'),
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', s.id,
        'event_id', s.event_id,
        'title', e.title,
        'placement', s.placement,
        'city', s.city,
        'category', s.category,
        'starts_on', s.starts_on,
        'price_pesewas', s.price_pesewas,
        'status', s.status
      ) order by s.starts_on nulls last, s.created_at)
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
      reviewed_at = pg_catalog.now(),
      reviewed_by = (select private.current_profile_id())
  where id = p_id and status = 'review';
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit('featured.' || p_decision, p_id::text, pg_catalog.jsonb_build_object('reason', p_reason));
  return pg_catalog.jsonb_build_object('ok', true, 'refund_fees', false);
end;
$fn$;

create or replace function public.admin_list_debts(p_status text default 'open')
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
    'rows', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', d.id,
        'organizer_id', d.organizer_id,
        'name', o.display_name,
        'amount_pesewas', d.amount_pesewas,
        'recovered_pesewas', d.recovered_pesewas,
        'held_pesewas', d.held_pesewas,
        'status', d.status,
        'reason', d.reason,
        'event_title', d.event_title,
        'since_on', d.since_on,
        'freeze_on', d.freeze_on,
        'reminders', d.reminders,
        'sales_paused', d.sales_paused
      ) order by d.created_at desc)
      from public.organizer_debts d
      join public.organizers o on o.id = d.organizer_id
      where p_status is null or d.status = p_status
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_debt_remind(p_id uuid)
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
  update public.organizer_debts
  set reminders = pg_catalog.concat_ws(', ', reminders, pg_catalog.to_char(pg_catalog.now() at time zone 'Africa/Accra', 'Dy DD Mon'))
  where id = p_id and status = 'open';
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.admin_audit('debt.remind', p_id::text, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.admin_debt_freeze(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_org uuid;
begin
  v_gate := private.admin_gate();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  update public.organizer_debts
  set status = 'frozen', sales_paused = true
  where id = p_id and status = 'open'
  returning organizer_id into v_org;
  if v_org is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1 from public.payout_freezes f
    where f.organizer_id = v_org and f.event_id is null and f.lifted_at is null
  ) then
    insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by)
    values (v_org, null, 'Owner froze an organiser with an open debt', (select private.current_profile_id()));
  end if;
  perform private.admin_audit('debt.freeze', p_id::text, pg_catalog.jsonb_build_object('organizer_id', v_org));
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

revoke all on function public.admin_list_verifications(text) from public, anon;
revoke all on function public.admin_decide_verification(uuid, text, text) from public, anon;
revoke all on function public.admin_list_flagged_events() from public, anon;
revoke all on function public.admin_decide_flag(uuid, text) from public, anon;
revoke all on function public.admin_list_refund_stops(text) from public, anon;
revoke all on function public.admin_decide_refund_stop(uuid, text) from public, anon;
revoke all on function public.admin_search_users(text) from public, anon;
revoke all on function public.admin_open_user(uuid) from public, anon;
revoke all on function public.admin_block_user(uuid, text) from public, anon;
revoke all on function public.admin_list_audit(int) from public, anon;
revoke all on function public.admin_list_staff() from public, anon;
revoke all on function public.admin_add_staff(uuid) from public, anon;
revoke all on function public.admin_list_featured() from public, anon;
revoke all on function public.admin_decide_featured(uuid, text, text) from public, anon;
revoke all on function public.admin_list_debts(text) from public, anon;
revoke all on function public.admin_debt_remind(uuid) from public, anon;
revoke all on function public.admin_debt_freeze(uuid) from public, anon;

grant execute on function public.admin_list_verifications(text) to authenticated;
grant execute on function public.admin_decide_verification(uuid, text, text) to authenticated;
grant execute on function public.admin_list_flagged_events() to authenticated;
grant execute on function public.admin_decide_flag(uuid, text) to authenticated;
grant execute on function public.admin_list_refund_stops(text) to authenticated;
grant execute on function public.admin_decide_refund_stop(uuid, text) to authenticated;
grant execute on function public.admin_search_users(text) to authenticated;
grant execute on function public.admin_open_user(uuid) to authenticated;
grant execute on function public.admin_block_user(uuid, text) to authenticated;
grant execute on function public.admin_list_audit(int) to authenticated;
grant execute on function public.admin_list_staff() to authenticated;
grant execute on function public.admin_add_staff(uuid) to authenticated;
grant execute on function public.admin_list_featured() to authenticated;
grant execute on function public.admin_decide_featured(uuid, text, text) to authenticated;
grant execute on function public.admin_list_debts(text) to authenticated;
grant execute on function public.admin_debt_remind(uuid) to authenticated;
grant execute on function public.admin_debt_freeze(uuid) to authenticated;
