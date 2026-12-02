-- Review of slice 010 (D-178). New migration only.
-- Signed-in members could set the cap on insert. An approval could replace the
-- cap with a lower amount. A platform admin could set is_platform_owner.

create or replace function private.protect_organizer_caps()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.sales_cap_pesewas := 300000;
      new.payout_ready := false;
      return new;
    end if;
    if new.sales_cap_pesewas is distinct from old.sales_cap_pesewas
       or new.payout_ready is distinct from old.payout_ready
    then
      raise exception 'organizer_cap_locked' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$fn$;

create or replace function private.protect_event_sales_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.sales_cap_pesewas := null;
      return new;
    end if;
    if new.sales_cap_pesewas is distinct from old.sales_cap_pesewas then
      raise exception 'event_cap_locked' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists organizers_protect_caps on public.organizers;
create trigger organizers_protect_caps
  before insert or update on public.organizers
  for each row
  execute function private.protect_organizer_caps();

drop trigger if exists events_protect_sales_cap on public.events;
create trigger events_protect_sales_cap
  before insert or update on public.events
  for each row
  execute function private.protect_event_sales_cap();

create or replace function private.protect_platform_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_platform_owner := false;
      return new;
    end if;
    if new.is_platform_owner is distinct from old.is_platform_owner then
      raise exception 'owner_flag_locked' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner
  before insert or update on public.profiles
  for each row
  execute function private.protect_platform_owner();

create or replace function private.effective_sales_cap(p_org uuid, p_event uuid)
returns int
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_cap int;
begin
  if private.organiser_graduated(p_org) then
    select coalesce(e.sales_cap_pesewas, 1000000) into v_cap
    from public.events e
    where e.id = p_event and e.organizer_id = p_org;
    return coalesce(v_cap, 1000000);
  end if;
  select coalesce(o.sales_cap_pesewas, 300000) into v_cap
  from public.organizers o
  where o.id = p_org;
  return coalesce(v_cap, 300000);
end;
$fn$;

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

  select * into v_req
  from public.limit_requests
  where id = p_id and status = 'pending'
  for update;
  if v_req.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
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
      decided_at = pg_catalog.now()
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

revoke all on function private.protect_platform_owner() from public, anon, authenticated;
revoke all on function private.effective_sales_cap(uuid, uuid) from public, anon, authenticated;
