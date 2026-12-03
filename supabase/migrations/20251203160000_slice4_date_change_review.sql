-- Review of slice 012. New migration only.
-- A closed or kept choice cannot take money. The rf- reference updates that refund only.

create or replace function private.note_refund_result(p_reference text, p_amount int, p_ok boolean, p_error text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_tries int;
begin
  if p_reference like 'rf-%' then
    select * into v_refund from public.refunds where refund_reference = p_reference limit 1;
    if v_refund.id is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  else
    select * into v_payment from public.payments where reference = p_reference limit 1;
    if v_payment.id is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select * into v_refund from public.refunds where payment_id = v_payment.id order by created_at desc limit 1;
  end if;
  if v_refund.id is null then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.missing', 'refund',
      pg_catalog.jsonb_build_object('reference', p_reference)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
  end if;
  if p_error = 'missing_refund_reference' then
    update public.refunds
    set status = 'needs_attention',
        last_error = 'missing_refund_reference',
        next_try_at = null,
        updated_at = pg_catalog.now()
    where id = v_refund.id;
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.needs_attention', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'needs_attention', 'last_error', 'missing_refund_reference')
    );
    return pg_catalog.jsonb_build_object('ok', true, 'status', 'needs_attention');
  end if;
  if p_ok then
    update public.refunds
    set status = 'sent', next_try_at = null, updated_at = pg_catalog.now(), tries = greatest(tries, 1)
    where id = v_refund.id;
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.sent', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'sent')
    );
    return pg_catalog.jsonb_build_object('ok', true, 'status', 'sent');
  end if;
  v_tries := coalesce(v_refund.tries, 0) + 1;
  update public.refunds
  set status = 'failed',
      tries = v_tries,
      next_try_at = pg_catalog.now() + make_interval(mins => least(60, power(2, v_tries))::int),
      updated_at = pg_catalog.now()
  where id = v_refund.id;
  perform private.audit_log_insert_svc(
    null, 'system', 'refund.failed', 'refund',
    pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'failed', 'tries', v_tries)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'status', 'failed', 'tries', v_tries);
end;
$$;


create or replace function public.note_refund_result(p_reference text, p_amount int, p_ok boolean, p_error text default null)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.note_refund_result(p_reference, p_amount, p_ok, p_error);
$$;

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
  v_bytes bytea;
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

  v_bytes := public.gen_random_bytes(4);
  v_code := pg_catalog.lpad((pg_catalog.mod(
    pg_catalog.get_byte(v_bytes, 0)::bigint * 16777216
    + pg_catalog.get_byte(v_bytes, 1)::bigint * 65536
    + pg_catalog.get_byte(v_bytes, 2)::bigint * 256
    + pg_catalog.get_byte(v_bytes, 3)::bigint,
    1000000::bigint
  ))::text, 6, '0');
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
  v_pay_ref text;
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

  if v_event.starts_at = p_starts_at
     and v_event.ends_at = p_ends_at
     and exists (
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

  for v_order in
    select * from public.orders o
    where o.event_id = p_event_id
      and o.status in ('paid', 'partly_refunded')
      and exists (
        select 1 from public.tickets t
        where t.order_id = o.id and t.voided_at is null
      )
  loop
    select p.reference into v_pay_ref
    from public.payments p
    where p.order_id = v_order.id and p.status = 'verified'
    order by p.created_at desc
    limit 1;
    v_buyer :=
      'The date of this event has moved to '
      || pg_catalog.to_char(p_starts_at at time zone 'Africa/Accra', 'YYYY-MM-DD HH24:MI')
      || ' (Africa/Accra). Do nothing and your ticket works on the new date. '
      || 'You have 14 days to keep your ticket or ask for the ticket price back. '
      || 'Fees are non-refundable. The venue is unchanged. '
      || 'Choose here: /c/' || coalesce(v_pay_ref, '') || '/date-change';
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
  v_refunds jsonb := '[]'::jsonb;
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

  if exists (
    select 1
    from public.tickets t
    join public.orders o on o.id = t.order_id
    join private.ticket_shares(o.id) s on s.ticket_id = t.id
    where t.id = any(p_ticket_ids)
      and t.voided_at is null
      and coalesce(s.share, 0) > 0
      and not exists (select 1 from public.refund_items ri where ri.ticket_id = t.id)
      and not exists (
        select 1
        from public.date_change_choices c
        join public.date_changes d on d.id = c.date_change_id
        where c.ticket_id = t.id
          and c.status = 'pending'
          and d.window_closes_at > pg_catalog.now()
      )
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'choice_closed');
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

    v_refunds := v_refunds || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'refund_reference', v_reference,
      'payment_reference', v_pay_ref,
      'amount_pesewas', v_amount
    ));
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
    'amount_pesewas', v_first_amount,
    'refunds', v_refunds
  );
end;
$fn$;



create or replace function public.buyer_date_change_tickets(p_reference text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_ids jsonb;
  v_start timestamptz;
  v_end timestamptz;
  v_title text;
  v_venue text;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden', 'ticket_ids', '[]'::jsonb);
  end if;
  select
    coalesce(pg_catalog.jsonb_agg(t.id order by t.created_at, t.id), '[]'::jsonb),
    min(e.starts_at),
    min(e.ends_at),
    min(e.title),
    min(e.venue_name)
  into v_ids, v_start, v_end, v_title, v_venue
  from public.tickets t
  join public.orders o on o.id = t.order_id
  join public.payments pay on pay.order_id = o.id
  join public.events e on e.id = o.event_id
  join public.date_change_choices c on c.ticket_id = t.id and c.status = 'pending'
  join public.date_changes d on d.id = c.date_change_id and d.window_closes_at > pg_catalog.now()
  where pay.reference = p_reference
    and pay.status = 'verified'
    and (t.buyer_profile_id = v_profile or o.buyer_profile_id = v_profile)
    and t.voided_at is null
    and o.status in ('paid', 'partly_refunded');
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'ticket_ids', coalesce(v_ids, '[]'::jsonb),
    'starts_at', v_start,
    'ends_at', v_end,
    'title', v_title,
    'venue', v_venue
  );
end;
$fn$;

revoke all on function public.buyer_date_change_tickets(text) from public, anon;
grant execute on function public.buyer_date_change_tickets(text) to authenticated, service_role;

revoke execute on function public.choose_date_change(uuid[], text) from anon;
revoke execute on function public.date_change_summary(uuid) from anon;
revoke execute on function private.guard_ticket_refund_cap() from anon;
