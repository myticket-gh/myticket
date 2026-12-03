-- Slice 012: move an event date, 14-day keep-or-refund, and a hard ticket-price cap.
-- New migration only. Reviewed migrations are unchanged.

alter table public.date_changes
  add column if not exists old_starts_at timestamptz,
  add column if not exists old_ends_at timestamptz,
  add column if not exists new_starts_at timestamptz,
  add column if not exists new_ends_at timestamptz,
  add column if not exists actor_id uuid,
  add column if not exists announced_at timestamptz,
  add column if not exists window_closes_at timestamptz;

create table if not exists public.date_change_choices (
  id uuid primary key default gen_random_uuid(),
  date_change_id uuid not null references public.date_changes (id),
  event_id uuid not null references public.events (id),
  ticket_id uuid not null references public.tickets (id),
  status text not null default 'pending' check (status in ('pending', 'kept', 'refunded')),
  decided_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists date_change_choices_ticket_created
  on public.date_change_choices (ticket_id, created_at desc);

alter table public.date_change_choices enable row level security;

drop policy if exists date_change_choices_member_select on public.date_change_choices;
create policy date_change_choices_member_select
  on public.date_change_choices
  for select
  to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = date_change_choices.event_id
        and e.organizer_id in (select private.organizer_ids_for_profile())
    )
  );

revoke all on public.date_change_choices from public, anon, authenticated;
grant select on public.date_change_choices to authenticated;

-- Shares for every ticket on an order. The last ticket, by created_at then id, takes the remainder.
create or replace function private.ticket_shares(p_order_id uuid)
returns table (ticket_id uuid, share int, voided_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id,
    (coalesce(o.ticket_pesewas, 0) / count(*) over ())
      + case
          when row_number() over (order by t.created_at, t.id) = count(*) over ()
            then coalesce(o.ticket_pesewas, 0) % count(*) over ()
          else 0
        end,
    t.voided_at
  from public.tickets t
  join public.orders o on o.id = t.order_id
  where t.order_id = p_order_id;
$$;

revoke all on function private.ticket_shares(uuid) from public, anon, authenticated;

-- Ticket-price refunds cannot add up to more than the order's ticket price.
-- Fee-including refunds (duplicate, coupon, amount mismatch) are not capped here.
create or replace function private.guard_ticket_refund_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap int;
  v_sum int;
begin
  if new.order_id is null or new.includes_fees is true or new.status = 'cancelled' then
    return new;
  end if;
  select ticket_pesewas into v_cap
  from public.orders
  where id = new.order_id
  for update;
  select coalesce(sum(amount_pesewas), 0)::int into v_sum
  from public.refunds
  where order_id = new.order_id
    and includes_fees is not true
    and status is distinct from 'cancelled';
  if coalesce(v_sum, 0) + coalesce(new.amount_pesewas, 0) > coalesce(v_cap, 0) then
    raise exception 'refund cap exceeded' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists refunds_guard_ticket_cap on public.refunds;
create trigger refunds_guard_ticket_cap
  before insert on public.refunds
  for each row execute function private.guard_ticket_refund_cap();

revoke all on function private.guard_ticket_refund_cap() from public;
grant execute on function private.guard_ticket_refund_cap() to anon, authenticated, service_role;

create or replace function public.request_date_change_code(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_code text;
  v_salt text;
  v_hash text;
  v_email text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1 from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if exists (
    select 1 from public.stepup_tokens t
    where t.profile_id = v_profile
      and t.action = 'change_date'
      and t.event_id = p_event_id
      and t.created_at > pg_catalog.now() - interval '60 seconds'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_soon');
  end if;

  v_code := pg_catalog.lpad((pg_catalog.floor(pg_catalog.random() * 1000000))::int::text, 6, '0');
  v_salt := pg_catalog.encode(public.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(public.digest(pg_catalog.convert_to(v_salt || ':' || v_code, 'utf8'), 'sha256'), 'hex');

  insert into public.stepup_tokens (profile_id, code_hash, code_salt, action, event_id, expires_at, attempts)
  values (v_profile, v_hash, v_salt, 'change_date', p_event_id, pg_catalog.now() + interval '10 minutes', 0);

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'change_date_code',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'Your code to move this event',
      'text', 'Your code to move this event is ' || v_code || '. It lasts 10 minutes and works once.',
      'event_id', p_event_id
    )
  );

  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.change_event_date(
  p_event_id uuid,
  p_code text,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_token public.stepup_tokens%rowtype;
  v_try text;
  v_count int;
  v_change uuid;
  v_closes timestamptz;
  v_order public.orders%rowtype;
  v_email text;
  v_buyer text;
  v_owner_email text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1 from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if v_event.status in ('ended', 'cancelled')
     or (v_event.starts_at is not null and v_event.starts_at <= pg_catalog.now())
     or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now())
     or exists (
       select 1 from public.ledger_journals j
       where j.event_id = p_event_id and j.kind = 'payout_released'
     ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact_support');
  end if;

  if exists (
    select 1 from public.date_changes d
    where d.event_id = p_event_id
      and d.new_starts_at = p_starts_at
      and d.new_ends_at = p_ends_at
  ) then
    select count(*)::int into v_count from public.date_changes where event_id = p_event_id;
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'changes_left', 2 - v_count);
  end if;

  select count(*)::int into v_count from public.date_changes where event_id = p_event_id;
  if v_count >= 2 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_changes_left');
  end if;

  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at or p_starts_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_date');
  end if;
  if p_starts_at > pg_catalog.now() + interval '90 days' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_far');
  end if;

  if p_code is null or pg_catalog.btrim(p_code) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
  end if;

  select * into v_token
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = 'change_date'
    and t.event_id = p_event_id
    and t.consumed_at is null
    and t.code_hash is not null
    and t.expires_at > pg_catalog.now()
  order by t.created_at desc
  limit 1;

  if v_token.id is null or v_token.attempts >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;

  v_try := pg_catalog.encode(
    public.digest(pg_catalog.convert_to(v_token.code_salt || ':' || p_code, 'utf8'), 'sha256'),
    'hex'
  );
  if v_try is distinct from v_token.code_hash then
    update public.stepup_tokens set attempts = attempts + 1 where id = v_token.id;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;

  update public.stepup_tokens set consumed_at = pg_catalog.now() where id = v_token.id;

  v_closes := pg_catalog.now() + interval '14 days';
  insert into public.date_changes (
    event_id, old_starts_at, old_ends_at, new_starts_at, new_ends_at, actor_id, announced_at, window_closes_at
  ) values (
    p_event_id, v_event.starts_at, v_event.ends_at, p_starts_at, p_ends_at, v_profile, pg_catalog.now(), v_closes
  ) returning id into v_change;

  update public.events
  set starts_at = p_starts_at, ends_at = p_ends_at
  where id = p_event_id;

  insert into public.date_change_choices (date_change_id, event_id, ticket_id, status)
  select v_change, p_event_id, t.id, 'pending'
  from public.tickets t
  join public.orders o on o.id = t.order_id
  where o.event_id = p_event_id
    and o.status in ('paid', 'partly_refunded')
    and coalesce(o.ticket_pesewas, 0) > 0
    and t.voided_at is null;

  v_buyer :=
    'The date of this event has moved. Do nothing and your ticket works on the new date. '
    || 'You can ask for the ticket price back within 14 working days. Fees are non-refundable. '
    || 'The venue is unchanged.';

  for v_order in
    select * from public.orders o
    where o.event_id = p_event_id
      and o.status in ('paid', 'partly_refunded')
      and exists (
        select 1 from public.tickets t
        where t.order_id = o.id and t.voided_at is null
      )
  loop
    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'email',
      'event_date_changed',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_order.buyer_email, ''),
        'subject', 'The date of your event has moved',
        'text', v_buyer,
        'order_id', v_order.id
      )
    );
    insert into public.outbox_messages (channel, template_id, payload)
    values (
      'whatsapp',
      'event_date_changed',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_order.buyer_phone, ''),
        'text', v_buyer,
        'order_id', v_order.id
      )
    );
  end loop;

  select u.email into v_owner_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = v_event.organizer_id;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'event_date_changed_organiser',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_owner_email, ''),
      'subject', 'You moved an event date',
      'text',
        'The date has moved. Sales continue on the new date. '
        || 'Refunds come out of the ticket money we hold for this event. '
        || 'Have staff open the gate link once they have signal, so the gate shows the new date.',
      'event_id', p_event_id
    )
  );

  update public.ticket_holds
  set status = 'released'
  where event_id = p_event_id and status = 'active';

  update public.orders
  set status = 'cancelled'
  where event_id = p_event_id and status in ('held', 'pending_payment');

  update public.gate_links
  set unlock_generation = unlock_generation + 1
  where event_id = p_event_id;

  perform private.audit_log_insert_svc(
    v_profile, 'user', 'event.date_changed', 'event',
    pg_catalog.jsonb_build_object('event_id', p_event_id, 'date_change_id', v_change)
  );

  return pg_catalog.jsonb_build_object('ok', true, 'changes_left', 2 - (v_count + 1));
end;
$fn$;

create or replace function public.choose_date_change(p_ticket_ids uuid[], p_choice text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_order public.orders%rowtype;
  v_payment uuid;
  v_pay_ref text;
  v_amount int;
  v_refund uuid;
  v_reference text;
  v_first_ref text;
  v_first_pay text;
  v_first_amount int;
  v_live int;
begin
  if p_choice not in ('keep', 'refund') or p_ticket_ids is null or cardinality(p_ticket_ids) = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_choice');
  end if;
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  if v_profile is null or exists (
    select 1
    from public.tickets t
    left join public.orders o on o.id = t.order_id
    where t.id = any(p_ticket_ids)
      and t.buyer_profile_id is distinct from v_profile
      and o.buyer_profile_id is distinct from v_profile
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  perform 1
  from public.orders
  where id in (select t.order_id from public.tickets t where t.id = any(p_ticket_ids))
  order by id
  for update;

  if p_choice = 'keep' then
    update public.date_change_choices
    set status = 'kept', decided_at = pg_catalog.now()
    where ticket_id = any(p_ticket_ids) and status = 'pending';
    perform private.audit_log_insert_svc(
      v_profile, 'user', 'date_change.kept', 'ticket',
      pg_catalog.jsonb_build_object('ticket_ids', to_jsonb(p_ticket_ids))
    );
    return pg_catalog.jsonb_build_object('ok', true);
  end if;

  if not exists (
    select 1
    from public.tickets t
    join public.orders o on o.id = t.order_id
    join private.ticket_shares(o.id) s on s.ticket_id = t.id
    where t.id = any(p_ticket_ids)
      and t.voided_at is null
      and coalesce(s.share, 0) > 0
      and not exists (select 1 from public.refund_items ri where ri.ticket_id = t.id)
  ) then
    if exists (
      select 1
      from public.tickets t
      join public.orders o on o.id = t.order_id
      where t.id = any(p_ticket_ids)
        and t.voided_at is null
        and coalesce(o.ticket_pesewas, 0) = 0
    ) then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'nothing_to_refund');
    end if;
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  for v_order in
    select * from public.orders
    where id in (select t.order_id from public.tickets t where t.id = any(p_ticket_ids))
    order by id
  loop
    select coalesce(sum(s.share), 0)::int into v_amount
    from private.ticket_shares(v_order.id) s
    join public.tickets t on t.id = s.ticket_id
    where t.id = any(p_ticket_ids)
      and t.voided_at is null
      and coalesce(s.share, 0) > 0
      and not exists (select 1 from public.refund_items ri where ri.ticket_id = t.id);
    if coalesce(v_amount, 0) <= 0 then
      continue;
    end if;

    select id, reference into v_payment, v_pay_ref
    from public.payments
    where order_id = v_order.id and status = 'verified'
    order by created_at desc
    limit 1;
    if v_payment is null then
      continue;
    end if;

    insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
    values (v_order.id, v_payment, v_amount, false, 'date_change', 'recorded')
    returning id, refund_reference into v_refund, v_reference;

    insert into public.refund_items (refund_id, ticket_id, amount_pesewas)
    select v_refund, s.ticket_id, s.share
    from private.ticket_shares(v_order.id) s
    join public.tickets t on t.id = s.ticket_id
    where t.id = any(p_ticket_ids)
      and t.voided_at is null
      and coalesce(s.share, 0) > 0
      and not exists (select 1 from public.refund_items ri where ri.ticket_id = t.id);

    update public.tickets t
    set voided_at = pg_catalog.now(), revocation = t.revocation + 1
    where t.id in (select ri.ticket_id from public.refund_items ri where ri.refund_id = v_refund);

    update public.date_change_choices
    set status = 'refunded', decided_at = pg_catalog.now()
    where ticket_id in (select ri.ticket_id from public.refund_items ri where ri.refund_id = v_refund)
      and status = 'pending';

    select count(*)::int into v_live
    from public.tickets
    where order_id = v_order.id and voided_at is null;
    update public.orders
    set status = case when v_live = 0 then 'refunded' else 'partly_refunded' end,
        outcome = 'date_change'
    where id = v_order.id;

    if v_first_ref is null then
      v_first_ref := v_reference;
      v_first_pay := v_pay_ref;
      v_first_amount := v_amount;
    end if;
  end loop;

  if v_first_ref is null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  perform private.audit_log_insert_svc(
    v_profile, 'user', 'date_change.refunded', 'ticket',
    pg_catalog.jsonb_build_object('ticket_ids', to_jsonb(p_ticket_ids), 'refund_reference', v_first_ref)
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'refund_reference', v_first_ref,
    'payment_reference', v_first_pay,
    'amount_pesewas', v_first_amount
  );
end;
$fn$;

create or replace function public.close_expired_date_change_windows()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_count int;
begin
  update public.date_change_choices c
  set status = 'kept', decided_at = pg_catalog.now()
  from public.date_changes d
  where c.date_change_id = d.id
    and c.status = 'pending'
    and d.window_closes_at <= pg_catalog.now();
  get diagnostics v_count = row_count;
  return pg_catalog.jsonb_build_object('ok', true, 'kept', v_count);
end;
$fn$;

create or replace function public.event_has_date_change(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.date_changes where event_id = p_event_id);
$$;

create or replace function public.date_change_summary(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_count int;
  v_blocked text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null or not exists (
    select 1 from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select count(*)::int into v_count from public.date_changes where event_id = p_event_id;
  v_blocked := null;
  if v_event.status in ('ended', 'cancelled')
     or (v_event.starts_at is not null and v_event.starts_at <= pg_catalog.now())
     or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now())
     or exists (
       select 1 from public.ledger_journals j
       where j.event_id = p_event_id and j.kind = 'payout_released'
     ) then
    v_blocked := 'contact_support';
  end if;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'title', v_event.title,
    'changes_left', 2 - v_count,
    'blocked', v_blocked
  );
end;
$fn$;

revoke all on function public.request_date_change_code(uuid) from public;
revoke all on function public.change_event_date(uuid, text, timestamptz, timestamptz) from public;
revoke all on function public.choose_date_change(uuid[], text) from public;
revoke all on function public.close_expired_date_change_windows() from public;
revoke all on function public.event_has_date_change(uuid) from public;
revoke all on function public.date_change_summary(uuid) from public;

grant execute on function public.request_date_change_code(uuid) to anon, authenticated, service_role;
grant execute on function public.change_event_date(uuid, text, timestamptz, timestamptz) to anon, authenticated, service_role;
grant execute on function public.choose_date_change(uuid[], text) to anon, authenticated, service_role;
grant execute on function public.close_expired_date_change_windows() to service_role;
grant execute on function public.event_has_date_change(uuid) to anon, authenticated, service_role;
grant execute on function public.date_change_summary(uuid) to anon, authenticated, service_role;

-- Cancel during an open window refunds only the tickets that are still live.
create or replace function public.cancel_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_order public.orders%rowtype;
  v_profile uuid;
  v_payment uuid;
  v_refund uuid;
  v_count int := 0;
  v_total int := 0;
  v_amount int;
  v_steps int;
  v_email text;
  v_buyer_text text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (
    select 1
    from public.organizer_members m
    where m.organizer_id = v_event.organizer_id
      and m.profile_id = v_profile
      and m.role = 'owner'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if v_event.status = 'cancelled' then
    select count(*)::int, coalesce(sum(amount_pesewas), 0)::int
      into v_count, v_total
    from public.refunds r
    join public.orders o on o.id = r.order_id
    where o.event_id = p_event_id and r.reason = 'event_cancelled';
    return pg_catalog.jsonb_build_object(
      'ok', true, 'already', true, 'error', 'already_cancelled',
      'orders_refunded', v_count, 'refund_total_pesewas', v_total
    );
  end if;

  if v_event.status = 'ended' or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ended');
  end if;

  if exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_paid_out');
  end if;

  delete from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.code_hash is null
    and t.created_at > pg_catalog.now() - interval '10 minutes';
  get diagnostics v_steps = row_count;
  if v_steps = 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
  end if;

  update public.events
  set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = v_profile
  where id = p_event_id;

  for v_order in
    select * from public.orders
    where event_id = p_event_id and status in ('paid', 'partly_refunded')
    order by created_at
  loop
    if coalesce(v_order.ticket_pesewas, 0) > 0 then
      select id into v_payment
      from public.payments
      where order_id = v_order.id and status = 'verified'
      order by created_at desc
      limit 1;
      if v_payment is not null then
        if not exists (select 1 from public.tickets t where t.order_id = v_order.id) then
          v_amount := v_order.ticket_pesewas;
        else
          select coalesce(sum(s.share), 0)::int into v_amount
          from private.ticket_shares(v_order.id) s
          where s.voided_at is null
            and not exists (select 1 from public.refund_items ri where ri.ticket_id = s.ticket_id);
        end if;
        if coalesce(v_amount, 0) > 0 then
          insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
          values (v_order.id, v_payment, v_amount, false, 'event_cancelled', 'recorded')
          returning id into v_refund;
          update public.refunds
          set refund_reference = 'rf-' || id::text, updated_at = pg_catalog.now()
          where id = v_refund;
          insert into public.refund_items (refund_id, ticket_id, amount_pesewas)
          select v_refund, s.ticket_id, s.share
          from private.ticket_shares(v_order.id) s
          where s.voided_at is null
            and not exists (select 1 from public.refund_items ri where ri.ticket_id = s.ticket_id);
          update public.orders set status = 'refunded', outcome = 'event_cancelled' where id = v_order.id;
          v_count := v_count + 1;
          v_total := v_total + v_amount;
          v_buyer_text :=
            'This event was cancelled. Your ticket price is going back to the Mobile Money wallet you paid with, within 14 working days. Fees are non-refundable.';
          insert into public.outbox_messages (channel, template_id, payload)
          values (
            'email',
            'event_cancelled_refund',
            pg_catalog.jsonb_build_object(
              'to', coalesce(v_order.buyer_email, ''),
              'subject', 'Your event was cancelled',
              'text', v_buyer_text,
              'order_id', v_order.id
            )
          );
          insert into public.outbox_messages (channel, template_id, payload)
          values (
            'whatsapp',
            'event_cancelled_whatsapp',
            pg_catalog.jsonb_build_object(
              'to', '',
              'text', v_buyer_text,
              'order_id', v_order.id
            )
          );
        end if;
      end if;
    end if;
  end loop;

  update public.tickets t
  set voided_at = pg_catalog.now(), revocation = t.revocation + 1
  from public.orders o
  where t.order_id = o.id and o.event_id = p_event_id and t.voided_at is null;

  update public.date_change_choices c
  set status = 'refunded', decided_at = pg_catalog.now()
  from public.tickets t
  join public.orders o on o.id = t.order_id
  where c.ticket_id = t.id
    and o.event_id = p_event_id
    and c.status = 'pending';

  update public.date_changes
  set window_closes_at = pg_catalog.now()
  where event_id = p_event_id and window_closes_at > pg_catalog.now();

  update public.ticket_holds
  set status = 'released'
  where event_id = p_event_id and status = 'active';

  update public.orders
  set status = 'cancelled'
  where event_id = p_event_id and status in ('held', 'pending_payment');

  select u.email into v_email
  from public.organizers o
  join public.profiles p on p.id = o.owner_profile_id
  join auth.users u on u.id = p.user_id
  where o.id = v_event.organizer_id;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'event_cancelled_organiser',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'You cancelled an event',
      'text', format('Refunds started for %s orders. Ticket-price total %s pesewas. Fees stay with My Ticket.', v_count, v_total),
      'event_id', p_event_id,
      'orders_refunded', v_count,
      'refund_total_pesewas', v_total
    )
  );

  perform private.audit_log_insert_svc(
    v_profile, 'user', 'cancel_event', 'event',
    pg_catalog.jsonb_build_object('event_id', p_event_id, 'orders_refunded', v_count, 'refund_total_pesewas', v_total)
  );

  return pg_catalog.jsonb_build_object(
    'ok', true, 'already', false, 'orders_refunded', v_count, 'refund_total_pesewas', v_total
  );
end;
$fn$;

-- An open date-change window blocks a clean event before the "not ended" check.
create or replace function public.clean_event_block(p_event_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_status public.event_status;
  v_ends timestamptz;
  v_paid int;
  v_qr int;
  v_open int;
  v_paid_tier int;
begin
  select status, ends_at into v_status, v_ends
  from public.events
  where id = p_event_id;
  if v_status is null then
    return 'not_ended';
  end if;
  if v_status = 'cancelled' then
    return 'cancelled';
  end if;
  if exists (
    select 1
    from public.date_changes d
    join public.date_change_choices c on c.date_change_id = d.id
    where d.event_id = p_event_id
      and d.window_closes_at > pg_catalog.now()
      and c.status = 'pending'
  ) then
    return 'open_date_change_window';
  end if;
  if v_ends is null or v_ends > pg_catalog.now() then
    return 'not_ended';
  end if;
  if v_ends > pg_catalog.now() - interval '72 hours' then
    return 'too_soon';
  end if;

  select count(*)::int into v_open
  from public.refunds r
  join public.orders o on o.id = r.order_id
  where o.event_id = p_event_id
    and r.status not in ('sent', 'succeeded', 'cancelled');
  if v_open > 0 then
    return 'open_refund';
  end if;

  select count(*)::int into v_paid_tier
  from public.ticket_tiers t
  where t.event_id = p_event_id and t.price_pesewas > 0;
  if v_paid_tier = 0 then
    return 'free';
  end if;

  select coalesce(pg_catalog.sum(o.face_value_pesewas), 0)::int into v_paid
  from public.orders o
  where o.event_id = p_event_id and o.status = 'paid';
  if v_paid < 50000 then
    return 'under_500';
  end if;

  select count(*)::int into v_qr
  from public.ticket_scans s
  join public.tickets t on t.id = s.ticket_id
  join public.orders o on o.id = t.order_id
  where o.event_id = p_event_id
    and s.admitted
    and s.counts_as_qr;
  if v_qr < 20 then
    return 'under_20_qr';
  end if;

  return 'ok';
end;
$fn$;

-- Held money after a partial refund is the original face minus ticket-price refunds.
create or replace function private.reconcile_event_money(p_event_id uuid)
returns table (
  ledger_held_pesewas int,
  expected_held_pesewas int,
  orders_face_paid_pesewas int,
  refunds_from_held_pesewas int,
  mismatch boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with paid as (
    select coalesce(sum(ticket_pesewas), 0)::int as face
    from public.orders
    where event_id = p_event_id and status in ('paid', 'partly_refunded', 'refunded')
  ),
  refunds as (
    select coalesce(sum(r.amount_pesewas), 0)::int as held_refunds
    from public.refunds r
    join public.orders o on o.id = r.order_id
    where o.event_id = p_event_id
      and o.status in ('paid', 'refunded', 'partly_refunded')
      and r.includes_fees = false
      and r.reason not in ('duplicate', 'late', 'amount_mismatch')
      and r.status in ('recorded', 'sent', 'succeeded', 'failed', 'needs_attention')
  )
  select
    private.event_held_balance_pesewas(p_event_id) as ledger_held_pesewas,
    (select face from paid) - (select held_refunds from refunds) as expected_held_pesewas,
    (select face from paid) as orders_face_paid_pesewas,
    (select held_refunds from refunds) as refunds_from_held_pesewas,
    private.event_held_balance_pesewas(p_event_id)
      <> ((select face from paid) - (select held_refunds from refunds)) as mismatch;
$$;

-- A voided ticket serves no key material. A partly refunded order still serves the tickets that remain.
create or replace function private.pass_for_token(p_token text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'ok', true,
    'reference', coalesce(payment.reference, 'free_' || o.id::text),
    'title', e.title,
    'venue', e.venue_name,
    'starts_at', e.starts_at,
    'ends_at', e.ends_at,
    'fixed_qr', ticket.fixed_qr,
    'slug', e.slug,
    'tier_name', tier.name,
    'seq', ticket.seq,
    'public_token', ticket.public_token,
    'holder_name', ticket.holder_name,
    'public_key', ticket.public_key,
    'private_ciphertext', secret.private_key_ciphertext,
    'backup_ciphertext', secret.backup_ciphertext,
    'key_id', secret.key_id,
    'revocation', ticket.revocation
  )
  from public.tickets as ticket
  join public.ticket_secrets as secret on secret.ticket_id = ticket.id
  join public.orders as o on o.id = ticket.order_id
  join public.events as e on e.id = o.event_id
  left join public.ticket_tiers as tier on tier.id = ticket.tier_id
  left join lateral (
    select reference from public.payments
     where order_id = o.id and status = 'verified'
     limit 1
  ) as payment on true
  where ticket.public_token = p_token
    and ticket.voided_at is null
    and o.status in ('paid', 'partly_refunded')
  limit 1;
$$;

-- Live event times stay. Voided tickets leave the pack.
create or replace function private.gate_pack(p_session_hash text, p_device_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_link public.gate_links%rowtype;
  v_ends timestamptz;
  v_starts timestamptz;
  v_redeemed timestamptz;
  v_tickets jsonb;
begin
  select link.* into v_link
  from public.gate_link_secrets as secret
  join public.gate_links as link on link.id = secret.gate_link_id
  where secret.session_hash = p_session_hash
    and secret.device_hash = p_device_hash
    and p_device_hash is not null
    and p_device_hash <> '';
  if v_link.id is null or v_link.revoked_at is not null or (v_link.expires_at is not null and v_link.expires_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  select starts_at, ends_at into v_starts, v_ends from public.events where id = v_link.event_id;
  if v_ends is not null and v_ends + interval '24 hours' <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  select secret.redeemed_at into v_redeemed
  from public.gate_link_secrets as secret
  where secret.gate_link_id = v_link.id;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'public_token', ticket.public_token,
    'public_key', ticket.public_key,
    'revocation', ticket.revocation,
    'fixed_qr', ticket.fixed_qr,
    'holder_name', ticket.holder_name,
    'tier_name', coalesce(tier.name, 'Ticket'),
    'voided_at', ticket.voided_at,
    'backup_code_hash', ticket.backup_code_hash,
    'buyer_phone', pg_catalog.right(pg_catalog.regexp_replace(coalesce(ord.buyer_phone, ''), '\D', '', 'g'), 4)
  )), '[]'::jsonb)
    into v_tickets
  from public.tickets as ticket
  left join public.orders as ord on ord.id = ticket.order_id
  left join public.ticket_tiers as tier on tier.id = ticket.tier_id
  where ticket.event_id = v_link.event_id
    and ticket.public_token is not null
    and ticket.voided_at is null;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'eventId', v_link.event_id,
    'startsAt', v_starts,
    'endsAt', v_ends,
    'redeemedAt', v_redeemed,
    'unlockGeneration', v_link.unlock_generation,
    'tickets', v_tickets
  );
end;
$$;
