-- A payment reference names a refund only when that payment has one.
-- A new date-change window marks the older pending choices kept.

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
    if (select count(*) from public.refunds where payment_id = v_payment.id) > 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'ambiguous_refund');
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

  update public.date_change_choices
  set status = 'kept', decided_at = pg_catalog.now()
  where event_id = p_event_id
    and status = 'pending';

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


