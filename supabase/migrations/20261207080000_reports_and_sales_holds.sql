-- 017. Reports against an event, and a manual sales/limit hold (D-195).
-- Does not read or write payout_freezes. Does not change release_event_payout.
-- limit_auto_approve_enabled stays default false.

delete from public.reports;

alter table public.reports
  add column event_id uuid not null references public.events (id),
  add column organizer_id uuid not null references public.organizers (id),
  add column report_type text not null,
  add column details text not null,
  add column contact text,
  add column status text not null default 'open',
  add column resolved_at timestamptz,
  add column resolved_by uuid references public.profiles (id),
  add column resolved_reason text;

alter table public.reports
  add constraint reports_type_chk check (report_type in ('scam', 'pay_outside', 'didnt_happen')),
  add constraint reports_details_chk check (length(pg_catalog.btrim(details)) > 0),
  add constraint reports_contact_chk check (contact is null or length(pg_catalog.btrim(contact)) > 0),
  add constraint reports_status_chk check (status in ('open', 'closed', 'dismissed')),
  add constraint reports_resolved_chk check (
    (status = 'open' and resolved_at is null and resolved_by is null and resolved_reason is null)
    or (
      status in ('closed', 'dismissed')
      and resolved_at is not null
      and resolved_by is not null
      and resolved_reason is not null
      and length(pg_catalog.btrim(resolved_reason)) > 0
    )
  );

create index reports_event_id_idx on public.reports (event_id, created_at);
create index reports_organizer_id_idx on public.reports (organizer_id);
create index reports_organizer_open_idx on public.reports (organizer_id) where status = 'open';
create index reports_resolved_by_idx on public.reports (resolved_by);

drop policy if exists "reports_select_admin" on public.reports;
drop policy if exists "reports_deny_writes" on public.reports;

revoke all on table public.reports from public, anon, authenticated, service_role;

comment on table public.reports is
  'A report against one public event. Open until the owner closes or dismisses it. Not an organiser-level report.';

create table public.sales_holds (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid references public.organizers (id),
  event_id uuid references public.events (id),
  reason text not null,
  set_by uuid not null references public.profiles (id),
  created_at timestamptz not null default pg_catalog.now(),
  lifted_at timestamptz,
  lifted_by uuid references public.profiles (id),
  lifted_reason text,
  constraint sales_holds_one_target_chk check (
    (organizer_id is not null and event_id is null)
    or (organizer_id is null and event_id is not null)
  ),
  constraint sales_holds_reason_chk check (length(pg_catalog.btrim(reason)) > 0),
  constraint sales_holds_lift_chk check (
    (lifted_at is null and lifted_by is null and lifted_reason is null)
    or (
      lifted_at is not null
      and lifted_by is not null
      and lifted_reason is not null
      and length(pg_catalog.btrim(lifted_reason)) > 0
    )
  )
);

create unique index sales_holds_one_active_organizer
  on public.sales_holds (organizer_id)
  where lifted_at is null and organizer_id is not null;

create unique index sales_holds_one_active_event
  on public.sales_holds (event_id)
  where lifted_at is null and event_id is not null;

create index sales_holds_organizer_id_idx on public.sales_holds (organizer_id);
create index sales_holds_event_id_idx on public.sales_holds (event_id);
create index sales_holds_set_by_idx on public.sales_holds (set_by);
create index sales_holds_lifted_by_idx on public.sales_holds (lifted_by);

alter table public.sales_holds enable row level security;
revoke all on table public.sales_holds from public, anon, authenticated, service_role;

comment on table public.sales_holds is
  'Manual sales and limit hold. Not a payout freeze. One active row per organiser and one per event.';

create function private.sales_held(p_organizer_id uuid, p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.sales_holds h
    where h.lifted_at is null
      and (
        (p_organizer_id is not null and h.organizer_id = p_organizer_id)
        or (p_event_id is not null and h.event_id = p_event_id)
      )
  );
$$;

revoke all on function private.sales_held(uuid, uuid) from public, anon, authenticated, service_role;

create function public.submit_event_report(
  p_event_id uuid,
  p_type text,
  p_details text,
  p_contact text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_id uuid;
  v_contact text;
  v_actor uuid;
begin
  select * into v_event from public.events where id = p_event_id;
  if p_event_id is null
     or v_event.id is null
     or v_event.visibility is distinct from 'public'
     or v_event.status not in ('published', 'ended', 'cancelled') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if p_type is null or p_type not in ('scam', 'pay_outside', 'didnt_happen') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_type');
  end if;
  if p_details is null
     or pg_catalog.length(pg_catalog.btrim(p_details)) = 0
     or pg_catalog.length(pg_catalog.btrim(p_details)) > 4000 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'details_required');
  end if;

  v_contact := nullif(pg_catalog.btrim(coalesce(p_contact, '')), '');
  if v_contact is not null and pg_catalog.length(v_contact) > 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact_too_long');
  end if;

  -- Serialize filings for this event. Three in an hour, or twenty in 24 hours, is rate_limit.
  perform 1 from public.events where id = v_event.id for update;
  if (
    select count(*)::int from public.reports r
    where r.event_id = v_event.id
      and r.created_at > pg_catalog.now() - interval '1 hour'
  ) >= 3
  or (
    select count(*)::int from public.reports r
    where r.event_id = v_event.id
      and r.created_at > pg_catalog.now() - interval '24 hours'
  ) >= 20 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'rate_limit');
  end if;

  insert into public.reports (event_id, organizer_id, report_type, details, contact, status)
  values (v_event.id, v_event.organizer_id, p_type, pg_catalog.btrim(p_details), v_contact, 'open')
  returning id into v_id;

  select p.id into v_actor from public.profiles p where p.user_id = (select auth.uid());
  perform private.audit_log_insert_svc(
    v_actor,
    case when v_actor is null then 'system' else 'user' end,
    'report.submit',
    'report',
    pg_catalog.jsonb_build_object('event_id', v_event.id, 'report_type', p_type)
  );

  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

create function public.list_event_reports()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_rows jsonb;
begin
  v_gate := private.owner_payout_actor();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  select coalesce(pg_catalog.jsonb_agg(item.payload order by item.open_first, item.created_at desc, item.id), '[]'::jsonb)
    into v_rows
  from (
    select
      r.id,
      r.created_at,
      case when r.status = 'open' then 0 else 1 end as open_first,
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'report_type', r.report_type,
        'event_id', r.event_id,
        'event_title', e.title,
        'created_at', r.created_at,
        'details', r.details,
        'contact', r.contact,
        'status', r.status
      ) as payload
    from public.reports r
    join public.events e on e.id = r.event_id
  ) item;
  return pg_catalog.jsonb_build_object('ok', true, 'reports', v_rows);
end;
$fn$;

create function public.resolve_event_report(p_id uuid, p_status text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_row public.reports%rowtype;
begin
  v_gate := private.owner_payout_actor();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;
  if p_status is null or p_status not in ('closed', 'dismissed') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_status');
  end if;
  if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;

  select * into v_row from public.reports where id = p_id for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.status <> 'open' then
    return pg_catalog.jsonb_build_object('ok', true, 'changed', false);
  end if;

  update public.reports
  set status = p_status,
      resolved_at = pg_catalog.now(),
      resolved_by = v_actor,
      resolved_reason = pg_catalog.btrim(p_reason)
  where id = v_row.id;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'report.resolve',
    'report',
    pg_catalog.jsonb_build_object(
      'id', v_row.id,
      'event_id', v_row.event_id,
      'status', p_status
    )
  );
  return pg_catalog.jsonb_build_object('ok', true, 'changed', true);
end;
$fn$;

create function public.set_sales_hold(p_organizer_id uuid, p_event_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_org uuid;
  v_existing uuid;
begin
  v_gate := private.owner_payout_actor();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;
  if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  if (p_organizer_id is null) = (p_event_id is null) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_target');
  end if;

  if p_organizer_id is not null then
    perform 1 from public.organizers where id = p_organizer_id for update;
    if not found then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  else
    select e.organizer_id into v_org from public.events e where e.id = p_event_id;
    if v_org is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform 1 from public.organizers where id = v_org for update;
    perform 1 from public.events where id = p_event_id for update;
  end if;

  select h.id into v_existing
  from public.sales_holds h
  where h.lifted_at is null
    and h.organizer_id is not distinct from p_organizer_id
    and h.event_id is not distinct from p_event_id
  for update;
  if v_existing is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'changed', false);
  end if;

  begin
    insert into public.sales_holds (organizer_id, event_id, reason, set_by)
    values (p_organizer_id, p_event_id, pg_catalog.btrim(p_reason), v_actor);
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', true, 'changed', false);
  end;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'sales_hold.set',
    'sales_hold',
    pg_catalog.jsonb_build_object('organizer_id', p_organizer_id, 'event_id', p_event_id)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'changed', true);
end;
$fn$;

create function public.lift_sales_hold(p_organizer_id uuid, p_event_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_id uuid;
begin
  v_gate := private.owner_payout_actor();
  if coalesce((v_gate ->> 'ok')::boolean, false) is not true then
    return v_gate;
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;
  if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  if (p_organizer_id is null) = (p_event_id is null) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_target');
  end if;

  select h.id into v_id
  from public.sales_holds h
  where h.lifted_at is null
    and h.organizer_id is not distinct from p_organizer_id
    and h.event_id is not distinct from p_event_id
  for update;
  if v_id is null then
    return pg_catalog.jsonb_build_object('ok', true, 'changed', false);
  end if;

  update public.sales_holds
  set lifted_at = pg_catalog.now(),
      lifted_by = v_actor,
      lifted_reason = pg_catalog.btrim(p_reason)
  where id = v_id;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'sales_hold.lift',
    'sales_hold',
    pg_catalog.jsonb_build_object('organizer_id', p_organizer_id, 'event_id', p_event_id)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'changed', true);
end;
$fn$;

revoke all on function public.submit_event_report(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.list_event_reports() from public, anon, authenticated, service_role;
revoke all on function public.resolve_event_report(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.set_sales_hold(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.lift_sales_hold(uuid, uuid, text) from public, anon, authenticated, service_role;

grant execute on function public.submit_event_report(uuid, text, text, text) to service_role;
grant execute on function public.list_event_reports() to authenticated;
grant execute on function public.resolve_event_report(uuid, text, text) to authenticated;
grant execute on function public.set_sales_hold(uuid, uuid, text) to authenticated;
grant execute on function public.lift_sales_hold(uuid, uuid, text) to authenticated;

-- 016b data reasons now read open reports and sales holds. The switch stays off.
create or replace function private.limit_auto_data_reasons(p_organizer_id uuid, p_event_id uuid, p_asked int)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_reasons text[] := '{}'::text[];
  v_created timestamptz;
  v_n int;
  v_qty numeric;
  v_prices numeric;
  v_product numeric;
  v_ceiling numeric;
begin
  if not exists (
    select 1
    from public.organizer_verifications v
    where v.organizer_id = p_organizer_id
      and v.ghana_card_verified_at is not null
      and v.name_matches is true
      and v.checked_by is not null
      and pg_catalog.btrim(v.checked_by) <> ''
  ) then
    v_reasons := pg_catalog.array_append(v_reasons, 'names_unverified');
  end if;

  if exists (
    select 1
    from public.reports r
    join public.events e on e.id = r.event_id
    where e.organizer_id = p_organizer_id
      and r.status = 'open'
  ) then
    v_reasons := pg_catalog.array_append(v_reasons, 'open_report');
  end if;

  if private.sales_held(p_organizer_id, p_event_id) then
    v_reasons := pg_catalog.array_append(v_reasons, 'sales_held');
  end if;

  select o.created_at into v_created
  from public.organizers o
  where o.id = p_organizer_id;
  if v_created is null or v_created > pg_catalog.now() - interval '14 days' then
    v_reasons := pg_catalog.array_append(v_reasons, 'account_too_new');
  end if;

  select count(*)::int,
         coalesce(sum(t.quantity::numeric), 0),
         coalesce(sum(t.price_pesewas::numeric), 0)
    into v_n, v_qty, v_prices
  from public.ticket_tiers t
  where t.event_id = p_event_id;
  if v_n = 0 then
    v_reasons := pg_catalog.array_append(v_reasons, 'tier_data_missing');
  else
    begin
      v_product := v_qty * v_prices;
      v_ceiling := trunc(v_product / v_n);
      if v_product > 9223372036854775807::numeric
         or v_product < -9223372036854775808::numeric
         or v_ceiling > 9223372036854775807::numeric
         or v_ceiling < -9223372036854775808::numeric
         or p_asked::numeric > v_ceiling then
        v_reasons := pg_catalog.array_append(v_reasons, 'above_capacity');
      end if;
    exception
      when numeric_value_out_of_range or division_by_zero or floating_point_exception then
        v_reasons := pg_catalog.array_append(v_reasons, 'above_capacity');
    end;
  end if;

  if not exists (
    select 1
    from public.events e
    join public.orders o on o.event_id = e.id
    join public.tickets tk on tk.order_id = o.id
    join public.ticket_scans s on s.ticket_id = tk.id
    where e.organizer_id = p_organizer_id
      and e.ends_at is not null
      and e.ends_at <= pg_catalog.now()
      and e.status is distinct from 'cancelled'::public.event_status
      and s.admitted is true
  ) then
    v_reasons := pg_catalog.array_append(v_reasons, 'no_past_event');
  end if;

  return v_reasons;
end;
$fn$;

revoke all on function private.limit_auto_data_reasons(uuid, uuid, int) from public, anon, authenticated, service_role;

create or replace function public.submit_limit_request(
  p_event_id uuid,
  p_asked_pesewas int,
  p_note text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_id uuid;
begin
  if p_asked_pesewas is null or p_asked_pesewas < 1 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_amount');
  end if;
  select e.organizer_id into v_org
  from public.events e
  where e.id = p_event_id
    and e.organizer_id in (select private.organizer_ids_for_profile());
  if v_org is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if private.sales_held(v_org, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sales_held');
  end if;
  if p_asked_pesewas <= private.effective_sales_cap(v_org, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_a_raise');
  end if;
  begin
    insert into public.limit_requests (organizer_id, event_id, asked_pesewas, note)
    values (v_org, p_event_id, p_asked_pesewas, pg_catalog.left(coalesce(p_note, ''), 500))
    returning id into v_id;
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_pending');
  end;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

create or replace function public.decide_limit_request(p_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_req public.limit_requests%rowtype;
  v_actor uuid;
  v_email text;
  v_graduated boolean;
  v_subject text;
  v_text text;
begin
  if not private.is_platform_admin() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'mfa_required');
  end if;

  select * into v_req
  from public.limit_requests
  where id = p_id and status = 'pending'
  for update;
  if v_req.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if p_approve and exists (
    select 1 from public.organizer_debts d where d.organizer_id = v_req.organizer_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'organizer_debt');
  end if;

  if p_approve and private.sales_held(v_req.organizer_id, v_req.event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sales_held');
  end if;

  if p_approve and v_req.asked_pesewas <= private.effective_sales_cap(v_req.organizer_id, v_req.event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_a_raise');
  end if;

  if p_approve and v_req.asked_pesewas > 1000000 then
    if not exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
        and p.is_platform_owner
    ) then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'owner_only');
    end if;
  end if;

  v_graduated := private.organiser_graduated(v_req.organizer_id);
  if p_approve then
    if v_graduated then
      update public.events
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.event_id;
    else
      update public.organizers
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.organizer_id;
    end if;
  end if;

  select id into v_actor from public.profiles where user_id = (select auth.uid());
  update public.limit_requests
  set status = case when p_approve then 'approved' else 'declined' end,
      decided_by = v_actor,
      decided_at = pg_catalog.now(),
      decision_source = 'admin'
  where id = v_req.id;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    'limit_request.decide',
    'limit_request',
    pg_catalog.jsonb_build_object(
      'id', v_req.id,
      'approve', p_approve,
      'asked_pesewas', v_req.asked_pesewas,
      'event_id', v_req.event_id
    )
  );

  select u.email into v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = v_req.organizer_id;

  v_subject := case when p_approve
    then 'Your sales limit was raised'
    else 'Your sales limit request was declined' end;
  v_text := case when p_approve
    then 'Your request to raise the sales limit was approved. The new limit is on your organiser dashboard.'
    else 'Your request to raise the sales limit was declined. Sales stay at the current limit.' end;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'limit_decision',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', v_subject,
      'text', v_text
    )
  );

  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.create_hold(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (
    select 1 from public.ticket_holds h where h.idempotency_key = p_idempotency_key
  ) then
    begin
      return private.create_hold(p_event_id, p_tier_id, p_quantity, p_idempotency_key);
    exception
      when sqlstate 'P0001' then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
    end;
  end if;
  if private.sales_held(v_event.organizer_id, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sales_held');
  end if;
  if exists (
    select 1 from public.organizer_debts d
    where d.organizer_id = v_event.organizer_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'organizer_debt');
  end if;
  if not private.event_on_sale(v_event) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  begin
    return private.create_hold(p_event_id, p_tier_id, p_quantity, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

create or replace function public.free_claim(
  p_event_id uuid, p_tier_id uuid, p_quantity int, p_buyer_name text, p_buyer_phone text, p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (
    select 1 from public.orders o where o.idempotency_key = p_idempotency_key
  ) then
    begin
      return private.free_claim(p_event_id, p_tier_id, p_quantity, p_buyer_name, p_buyer_phone, p_idempotency_key);
    exception
      when sqlstate 'P0001' then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
    end;
  end if;
  if private.sales_held(v_event.organizer_id, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sales_held');
  end if;
  if exists (
    select 1 from public.organizer_debts d
    where d.organizer_id = v_event.organizer_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'organizer_debt');
  end if;
  if not private.event_on_sale(v_event) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  begin
    return private.free_claim(p_event_id, p_tier_id, p_quantity, p_buyer_name, p_buyer_phone, p_idempotency_key);
  exception
    when sqlstate 'P0001' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end;
end;
$$;

create or replace function private.start_pack_payment(
  p_event_id uuid,
  p_pack_size int,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $pack$
declare
  v_face int;
  v_quote jsonb;
  v_org uuid;
  v_existing public.organizer_free_ticket_packs%rowtype;
  v_id uuid;
  v_reference text;
  v_buyer int;
  v_role text;
  v_url text;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;

  select * into v_existing
  from public.organizer_free_ticket_packs
  where idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    v_url := case when v_existing.status = 'pending_payment' then v_existing.authorization_url else null end;
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id,
      'authorization_url', v_url
    );
  end if;

  v_face := case p_pack_size
    when 50 then 2500
    when 100 then 5000
    when 150 then 7500
    when 250 then 12500
    else null
  end;
  if v_face is null then
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;

  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null then
    return jsonb_build_object('ok', false, 'error', 'needs_fix');
  end if;
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), session_user::text);
  if v_role not in ('postgres', 'service_role')
     and v_org not in (select private.organizer_ids_for_profile()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if private.sales_held(v_org, p_event_id) then
    return jsonb_build_object('ok', false, 'error', 'sales_held');
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_face,
    'quantity', 1,
    'admits_count', 1
  )));
  v_buyer := (v_quote->>'buyer_total_pesewas')::int;
  v_reference := 'pk_' || replace(gen_random_uuid()::text, '-', '');

  begin
    insert into public.organizer_free_ticket_packs (
      organizer_id, event_id, pack_size, tickets_bought, tickets_used,
      price_pesewas, buyer_total_pesewas, status, idempotency_key, payment_reference
    ) values (
      v_org, p_event_id, p_pack_size, 0, 0,
      v_face, v_buyer, 'pending_payment', p_idempotency_key, v_reference
    ) returning id into v_id;
    insert into public.payments (
      organizer_id, reference, idempotency_key, status, amount_pesewas, currency, channel, provider
    ) values (
      v_org, v_reference, p_idempotency_key, 'pending', v_buyer, 'GHS', 'pack', 'paystack'
    );
  exception when unique_violation then
    select * into v_existing
    from public.organizer_free_ticket_packs
    where idempotency_key = p_idempotency_key;
    v_url := case when v_existing.status = 'pending_payment' then v_existing.authorization_url else null end;
    return jsonb_build_object(
      'ok', true,
      'replay', true,
      'reference', v_existing.payment_reference,
      'amount_pesewas', v_existing.buyer_total_pesewas,
      'pack_id', v_existing.id,
      'authorization_url', v_url
    );
  end;

  return jsonb_build_object(
    'ok', true,
    'replay', false,
    'reference', v_reference,
    'amount_pesewas', v_buyer,
    'ticket_pesewas', (v_quote->>'ticket_pesewas')::int,
    'booking_fee_pesewas', (v_quote->>'booking_fee_pesewas')::int,
    'payment_fee_pesewas', (v_quote->>'payment_fee_pesewas')::int,
    'pack_id', v_id
  );
end;
$pack$;

-- Replace only the success-audit labels. The GH¢10,000 cap, 30-day window, batch of 5,
-- skip locked, pending guard, and cap writes stay as 016b wrote them. Grants stay service_role.
create or replace function private.auto_approve_limit_requests(p_limit int default 5)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_enabled boolean;
  v_limit int;
  v_req public.limit_requests%rowtype;
  v_reasons text[];
  v_updated uuid;
  v_graduated boolean;
  v_email text;
  v_approved jsonb := '[]'::jsonb;
  v_pending jsonb := '[]'::jsonb;
  v_checks text[];
begin
  select coalesce((
    select c.limit_auto_approve_enabled
    from public.payout_release_controls c
    where c.id = 1
  ), false)
  into v_enabled;

  if not v_enabled then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'enabled', false,
      'approved', '[]'::jsonb,
      'pending', '[]'::jsonb
    );
  end if;

  v_limit := least(5, case when p_limit is null or p_limit < 1 then 5 else p_limit end);

  for v_req in
    select *
    from public.limit_requests
    where status = 'pending'
      and asked_pesewas <= 1000000
    order by created_at, id
    limit v_limit
    for update skip locked
  loop
    v_reasons := '{}'::text[];
    if v_req.asked_pesewas <= private.effective_sales_cap(v_req.organizer_id, v_req.event_id) then
      v_reasons := pg_catalog.array_append(v_reasons, 'not_a_raise');
    end if;
    if exists (
      select 1 from public.organizer_debts d where d.organizer_id = v_req.organizer_id
    ) then
      v_reasons := pg_catalog.array_append(v_reasons, 'organizer_debt');
    end if;
    if exists (
      select 1
      from public.limit_requests prev
      where prev.organizer_id = v_req.organizer_id
        and prev.decision_source = 'system'
        and prev.status = 'approved'
        and prev.decided_at > pg_catalog.now() - interval '30 days'
        and prev.id is distinct from v_req.id
    ) then
      v_reasons := pg_catalog.array_append(v_reasons, 'auto_within_30_days');
    end if;
    v_reasons := v_reasons || coalesce(
      private.limit_auto_data_reasons(v_req.organizer_id, v_req.event_id, v_req.asked_pesewas),
      array['reports_unavailable', 'freeze_unavailable']::text[]
    );

    if coalesce(pg_catalog.array_length(v_reasons, 1), 0) > 0 then
      v_pending := v_pending || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('id', v_req.id, 'reasons', pg_catalog.to_jsonb(v_reasons))
      );
      continue;
    end if;

    v_updated := null;
    update public.limit_requests
    set status = 'approved',
        decided_at = pg_catalog.now(),
        decided_by = null,
        decision_source = 'system'
    where id = v_req.id
      and status = 'pending'
    returning id into v_updated;
    if v_updated is null then
      continue;
    end if;

    v_graduated := private.organiser_graduated(v_req.organizer_id);
    if v_graduated then
      update public.events
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.event_id;
    else
      update public.organizers
      set sales_cap_pesewas = v_req.asked_pesewas
      where id = v_req.organizer_id;
    end if;

    v_checks := array[
      case when 'names_unverified' = any (v_reasons) then 'names_unverified' else 'names_match' end,
      case when 'open_report' = any (v_reasons) then 'open_report' else 'no_open_report' end,
      case when 'sales_held' = any (v_reasons) then 'sales_held' else 'no_sales_hold' end,
      case when 'organizer_debt' = any (v_reasons) then 'organizer_debt' else 'no_debt' end,
      case when 'account_too_new' = any (v_reasons) then 'account_too_new' else 'account_age' end,
      case
        when 'tier_data_missing' = any (v_reasons) then 'tier_data_missing'
        when 'above_capacity' = any (v_reasons) then 'above_capacity'
        else 'within_capacity'
      end,
      case when 'no_past_event' = any (v_reasons) then 'no_past_event' else 'past_event' end
    ];
    perform private.audit_log_insert_svc(
      null,
      'system',
      'limit_request.auto_approve',
      'limit_request',
      pg_catalog.jsonb_build_object(
        'actor', 'System',
        'id', v_req.id,
        'asked_pesewas', v_req.asked_pesewas,
        'event_id', v_req.event_id,
        'checks', pg_catalog.to_jsonb(v_checks)
      )
    );

    select u.email into v_email
    from public.organizers o
    join public.profiles p on p.id = o.owner_profile_id
    join auth.users u on u.id = p.user_id
    where o.id = v_req.organizer_id;

    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'email',
      'limit_decision',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_email, ''),
        'subject', 'Your sales limit was raised',
        'text', 'Your request to raise the sales limit was approved. The new limit is on your organiser dashboard.'
      )
    );

    v_approved := v_approved || pg_catalog.jsonb_build_array(pg_catalog.to_jsonb(v_req.id));
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'enabled', true,
    'approved', v_approved,
    'pending', v_pending
  );
end;
$fn$;


revoke all on function private.auto_approve_limit_requests(int) from public, anon, authenticated, service_role;
grant execute on function private.auto_approve_limit_requests(int) to service_role;
