-- Cancel step-up: hashed email code, server-side CANCEL, and one amount per ticket.

alter table public.stepup_tokens
  add column if not exists code_hash text,
  add column if not exists code_salt text,
  add column if not exists action text,
  add column if not exists event_id uuid,
  add column if not exists expires_at timestamptz,
  add column if not exists attempts int not null default 0,
  add column if not exists consumed_at timestamptz;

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
    where event_id = p_event_id and status = 'paid'
    order by created_at
  loop
    if coalesce(v_order.ticket_pesewas, 0) > 0 then
      select id into v_payment
      from public.payments
      where order_id = v_order.id and status = 'verified'
      order by created_at desc
      limit 1;
      if v_payment is not null then
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (v_order.id, v_payment, v_order.ticket_pesewas, false, 'event_cancelled', 'recorded')
        returning id into v_refund;
        update public.refunds
        set refund_reference = 'rf-' || id::text, updated_at = pg_catalog.now()
        where id = v_refund;
        insert into public.refund_items (refund_id, ticket_id, amount_pesewas)
        select v_refund,
               numbered.id,
               (v_order.ticket_pesewas / numbered.ticket_count)
                 + case when numbered.n = numbered.ticket_count then v_order.ticket_pesewas % numbered.ticket_count else 0 end
        from (
          select t.id,
                 row_number() over (order by t.created_at, t.id) as n,
                 count(*) over () as ticket_count
          from public.tickets t
          where t.order_id = v_order.id
        ) numbered;
        update public.orders set status = 'refunded', outcome = 'event_cancelled' where id = v_order.id;
        v_count := v_count + 1;
        v_total := v_total + v_order.ticket_pesewas;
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
  end loop;

  update public.tickets t
  set voided_at = pg_catalog.now(), revocation = t.revocation + 1
  from public.orders o
  where t.order_id = o.id and o.event_id = p_event_id and t.voided_at is null;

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


-- Email code for cancel: hash only, bound to the user, the action and the event.

create or replace function public.request_cancel_code(p_event_id uuid)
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
      and t.action = 'cancel_event'
      and t.event_id = p_event_id
      and t.created_at > pg_catalog.now() - interval '60 seconds'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  v_code := pg_catalog.lpad((pg_catalog.floor(pg_catalog.random() * 1000000))::int::text, 6, '0');
  v_salt := pg_catalog.encode(public.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(public.digest(pg_catalog.convert_to(v_salt || ':' || v_code, 'utf8'), 'sha256'), 'hex');

  insert into public.stepup_tokens (profile_id, code_hash, code_salt, action, event_id, expires_at, attempts)
  values (v_profile, v_hash, v_salt, 'cancel_event', p_event_id, pg_catalog.now() + interval '10 minutes', 0);

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  insert into public.outbox_messages (channel, template_id, payload)
  values (
    'email',
    'cancel_event_code',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'subject', 'Your code to cancel this event',
      'text', 'Your code to cancel this event is ' || v_code || '. It lasts 10 minutes and works once.',
      'event_id', p_event_id
    )
  );

  return pg_catalog.jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.cancel_event(p_event_id uuid, p_confirm text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_token public.stepup_tokens%rowtype;
  v_other public.stepup_tokens%rowtype;
  v_try text;
  v_result jsonb;
begin
  if p_confirm is distinct from 'CANCEL' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'confirm_required');
  end if;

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
  if v_event.status = 'cancelled' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'already_cancelled');
  end if;

  select * into v_token
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = 'cancel_event'
    and t.event_id = p_event_id
    and t.consumed_at is null
    and t.code_hash is not null
  order by t.created_at desc
  limit 1;

  if v_token.id is not null and v_token.attempts >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  if v_token.id is not null then
    v_try := pg_catalog.encode(
      public.digest(pg_catalog.convert_to(v_token.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
      'hex'
    );
  end if;

  if v_token.id is null or v_try is distinct from v_token.code_hash then
    for v_other in
      select * from public.stepup_tokens t
      where t.profile_id = v_profile
        and t.action = 'cancel_event'
        and t.consumed_at is null
        and t.code_hash is not null
        and t.event_id is distinct from p_event_id
    loop
      v_try := pg_catalog.encode(
        public.digest(pg_catalog.convert_to(v_other.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
        'hex'
      );
      if v_try = v_other.code_hash then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_event');
      end if;
    end loop;
    if v_token.id is not null then
      update public.stepup_tokens
      set attempts = attempts + 1
      where id = v_token.id;
      if v_token.attempts + 1 >= 3 then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_attempts');
      end if;
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_code');
  end if;

  if v_token.expires_at is not null and v_token.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'code_expired');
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

  update public.stepup_tokens set consumed_at = pg_catalog.now() where id = v_token.id;
  insert into public.stepup_tokens (profile_id) values (v_profile);
  v_result := public.cancel_event(p_event_id);
  return v_result;
end;
$fn$;

create or replace function public.cancel_event_summary(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_event public.events%rowtype;
  v_orders int;
  v_total int;
  v_blocked text;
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
  select count(*)::int, coalesce(sum(ticket_pesewas), 0)::int
    into v_orders, v_total
  from public.orders
  where event_id = p_event_id and status = 'paid';
  v_blocked := null;
  if v_event.status = 'ended' or (v_event.ends_at is not null and v_event.ends_at <= pg_catalog.now()) then
    v_blocked := 'ended';
  end if;
  if exists (
    select 1 from public.ledger_journals j
    where j.event_id = p_event_id and j.kind = 'payout_released'
  ) then
    v_blocked := 'already_paid_out';
  end if;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'title', v_event.title,
    'paid_orders', v_orders,
    'refund_pesewas', v_total,
    'blocked', v_blocked
  );
end;
$fn$;

revoke all on function public.request_cancel_code(uuid) from public, anon;
revoke all on function public.cancel_event(uuid, text, text) from public, anon;
revoke all on function public.cancel_event_summary(uuid) from public, anon;
grant execute on function public.request_cancel_code(uuid) to authenticated, service_role;
grant execute on function public.cancel_event(uuid, text, text) to authenticated, service_role;
grant execute on function public.cancel_event_summary(uuid) to authenticated, service_role;
