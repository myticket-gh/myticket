-- Organiser cancel: one batch of ticket-price refunds, notices, and a step-up.
-- New migration only. Existing migrations are unchanged.

alter table public.events
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid;

create unique index if not exists outbox_cancel_buyer_once
  on public.outbox_messages (channel, template_id, (payload->>'order_id'))
  where template_id = 'event_cancelled_refund' and payload ? 'order_id';

create unique index if not exists outbox_cancel_organiser_once
  on public.outbox_messages (channel, template_id, (payload->>'event_id'))
  where template_id = 'event_cancelled_organiser' and payload ? 'event_id';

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
        select v_refund, t.id, v_order.ticket_pesewas
        from public.tickets t
        where t.order_id = v_order.id;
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

create or replace function public.event_refund_progress(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_profile uuid;
  v_rows jsonb;
begin
  select id into v_profile from public.profiles where user_id = (select auth.uid());
  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null or not exists (
    select 1 from public.organizer_members m
    where m.organizer_id = v_org and m.profile_id = v_profile
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'buyer_name', o.buyer_name,
    'tier_name', ti.name,
    'status', coalesce(r.status, o.status)
  )), '[]'::jsonb)
  into v_rows
  from public.orders o
  left join public.refunds r on r.order_id = o.id
  left join public.order_items oi on oi.order_id = o.id
  left join public.ticket_tiers ti on ti.id = oi.tier_id
  where o.event_id = p_event_id;
  return v_rows;
end;
$fn$;

create or replace function public.ticket_refund_state(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_status text;
  v_voided timestamptz;
begin
  select o.status, t.voided_at into v_status, v_voided
  from public.payments p
  join public.orders o on o.id = p.order_id
  left join public.tickets t on t.order_id = o.id
  where p.reference = p_reference
  limit 1;
  if v_status is null then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  if v_status = 'refunded' or v_voided is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'state', 'refunded');
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'state', 'in_progress');
end;
$fn$;

create or replace function private.claim_whatsapp_outbox(p_limit int, p_owner text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_limit int := least(greatest(coalesce(p_limit, 20), 0), 20);
begin
  if p_owner is null or length(p_owner) < 8 then
    return '[]'::jsonb;
  end if;

  with picked as (
    select id
      from public.outbox_messages
     where channel = 'whatsapp'
       and status = 'pending'
       and coalesce(template_id, '') not like 'event_cancelled%'
     order by created_at
     limit v_limit
       for update skip locked
  ),
  updated as (
    update public.outbox_messages as message
       set status = 'leased',
           lease_owner = p_owner,
           lease_expires_at = pg_catalog.now() + interval '60 seconds'
      from picked
     where message.id = picked.id
    returning message.id, message.payload, message.template_id
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', updated.id,
    'payload', updated.payload,
    'template_id', updated.template_id
  )), '[]'::jsonb)
    into v_rows
  from updated;

  return coalesce(v_rows, '[]'::jsonb);
end;
$$;

revoke all on function public.cancel_event(uuid) from public;
grant execute on function public.cancel_event(uuid) to anon, authenticated, service_role;
revoke all on function public.event_refund_progress(uuid) from public, anon;
grant execute on function public.event_refund_progress(uuid) to authenticated, service_role;
revoke all on function public.ticket_refund_state(text) from public;
grant execute on function public.ticket_refund_state(text) to anon, authenticated, service_role;
