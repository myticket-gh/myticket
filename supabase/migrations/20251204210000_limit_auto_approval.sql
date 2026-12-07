-- 016b. Automatic sales-limit approval, off until the owner switches it on (D-194).
-- Reports and a sales-or-limit freeze flag are not stored in a form this rule can read,
-- so those two checks fail closed. This file does not read or write a payout freeze.

alter table public.payout_release_controls
  add column limit_auto_approve_enabled boolean not null default false;

comment on column public.payout_release_controls.limit_auto_approve_enabled is
  'Owner switch for automatic sales-limit approval. Missing row or false means off. Does not change release_enabled or paused.';

alter table public.limit_requests
  add column decision_source text not null default 'admin';

alter table public.limit_requests
  add constraint limit_requests_decision_source_check
  check (decision_source in ('admin', 'system'));

comment on column public.limit_requests.decision_source is
  'admin for a hand decision, system for an automatic approval. The 30-day clock counts system only.';

-- The five data checks. Reports and freeze fail closed on this schema.
create function private.limit_auto_data_reasons(p_organizer_id uuid, p_event_id uuid, p_asked int)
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

  v_reasons := pg_catalog.array_append(v_reasons, 'reports_unavailable');
  v_reasons := pg_catalog.array_append(v_reasons, 'freeze_unavailable');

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
    -- numeric, then fail closed: a bigint overflow would abort the minute and retry forever.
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

create function private.auto_approve_limit_requests(p_limit int default 5)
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
      'reports_unavailable',
      'freeze_unavailable',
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

create function public.auto_approve_limit_requests(p_limit int default 5)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.auto_approve_limit_requests(p_limit);
$$;

create function private.queue_limit_auto_daily_summary(p_now timestamptz default pg_catalog.now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_day date;
  v_n int;
  v_email text;
begin
  v_day := (p_now at time zone 'Africa/Accra')::date;
  select count(*)::int into v_n
  from public.limit_requests
  where decision_source = 'system'
    and status = 'approved'
    and (decided_at at time zone 'Africa/Accra')::date = v_day;
  if v_n = 0 then
    return pg_catalog.jsonb_build_object('ok', true, 'queued', false);
  end if;

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.is_platform_owner
  limit 1;

  begin
    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'limit_auto_daily_summary',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_email, ''),
        'subject', 'Automatic sales-limit approvals',
        'text', pg_catalog.format(
          'Automatic sales-limit approvals on %s (Africa/Accra): %s.',
          v_day,
          v_n
        )
      ),
      'limit-auto-daily:' || v_day::text
    );
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', true, 'queued', true, 'already', true);
  end;
  return pg_catalog.jsonb_build_object('ok', true, 'queued', true, 'already', false);
end;
$fn$;

create function public.queue_limit_auto_daily_summary(p_now timestamptz default pg_catalog.now())
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.queue_limit_auto_daily_summary(p_now);
$$;

create function public.set_limit_auto_approve_enabled(p_enabled boolean, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_n int;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;

  update public.payout_release_controls
  set limit_auto_approve_enabled = p_enabled
  where id = 1;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'controls_missing');
  end if;

  perform private.audit_log_insert_svc(
    (v_gate ->> 'actor_id')::uuid,
    'user',
    'limit_auto.switch',
    'payout_release_controls',
    pg_catalog.jsonb_build_object('reason', p_reason, 'enabled', p_enabled)
  );
  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create function public.limit_auto_rule_view()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_enabled boolean;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'error', v_gate ->> 'error',
      'enabled', false
    );
  end if;
  select c.limit_auto_approve_enabled into v_enabled
  from public.payout_release_controls c
  where c.id = 1;
  return pg_catalog.jsonb_build_object('ok', true, 'enabled', coalesce(v_enabled, false));
end;
$fn$;

-- Hand path keeps admin and aal2. It only records the hand marker.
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

  -- Password-only (aal1) and missing aal both stop here. No cap write, status change, audit, or email.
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

revoke all on function private.limit_auto_data_reasons(uuid, uuid, int) from public, anon, authenticated, service_role;
revoke all on function private.auto_approve_limit_requests(int) from public, anon, authenticated, service_role;
revoke all on function public.auto_approve_limit_requests(int) from public, anon, authenticated, service_role;
revoke all on function private.queue_limit_auto_daily_summary(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.queue_limit_auto_daily_summary(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.set_limit_auto_approve_enabled(boolean, text) from public, anon, authenticated, service_role;
revoke all on function public.limit_auto_rule_view() from public, anon, authenticated, service_role;

grant execute on function private.auto_approve_limit_requests(int) to service_role;
grant execute on function public.auto_approve_limit_requests(int) to service_role;
grant execute on function private.queue_limit_auto_daily_summary(timestamptz) to service_role;
grant execute on function public.queue_limit_auto_daily_summary(timestamptz) to service_role;
grant execute on function public.set_limit_auto_approve_enabled(boolean, text) to authenticated;
grant execute on function public.limit_auto_rule_view() to authenticated;
