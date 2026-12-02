-- Slice 4 sales limits (D-172 to D-177). New migration only.
-- Disputes are not stored yet. clean_event_block treats them as none. Re-test in 011 and 014.

alter table public.events
  add column if not exists sales_cap_pesewas int;

comment on column public.organizers.sales_cap_pesewas is
  'New-organiser total across all events, in pesewas. Default GH¢3,000. After a clean event the per-event cap on events.sales_cap_pesewas applies.';

comment on column public.events.sales_cap_pesewas is
  'Per-event cap after the organiser has one clean event. Null means the GH¢10,000 default.';

create table public.limit_requests (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id),
  event_id uuid not null references public.events (id),
  asked_pesewas int not null check (asked_pesewas > 0),
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create unique index limit_requests_one_pending
  on public.limit_requests (organizer_id)
  where status = 'pending';

alter table public.limit_requests enable row level security;

revoke all on public.limit_requests from public, anon, authenticated;
grant select on public.limit_requests to authenticated, service_role;

create policy limit_requests_select on public.limit_requests
  for select to authenticated
  using (
    organizer_id in (select private.organizer_ids_for_profile())
    or private.is_platform_admin()
  );

-- Invoker on purpose: current_user must be the caller. A definer would see the owner and never lock the columns.
create or replace function private.protect_organizer_caps()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if current_user in ('authenticated', 'anon')
     and (
       new.sales_cap_pesewas is distinct from old.sales_cap_pesewas
       or new.payout_ready is distinct from old.payout_ready
     )
  then
    raise exception 'organizer_cap_locked' using errcode = '42501';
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
  if current_user in ('authenticated', 'anon')
     and new.sales_cap_pesewas is distinct from old.sales_cap_pesewas
  then
    raise exception 'event_cap_locked' using errcode = '42501';
  end if;
  return new;
end;
$fn$;

drop trigger if exists organizers_protect_caps on public.organizers;
create trigger organizers_protect_caps
  before update on public.organizers
  for each row
  execute function private.protect_organizer_caps();

drop trigger if exists events_protect_sales_cap on public.events;
create trigger events_protect_sales_cap
  before update on public.events
  for each row
  execute function private.protect_event_sales_cap();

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
  -- Disputes are not a table yet. Treat them as none. Re-test when 011/014 store disputes.
  select status, ends_at into v_status, v_ends
  from public.events
  where id = p_event_id;
  if v_status is null then
    return 'not_ended';
  end if;
  if v_status = 'cancelled' then
    return 'cancelled';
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
    and r.status not in ('sent', 'succeeded', 'failed', 'cancelled');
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

create or replace function private.organiser_graduated(p_organizer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select exists (
    select 1
    from public.events ev
    where ev.organizer_id = p_organizer_id
      and public.clean_event_block(ev.id) = 'ok'
  );
$fn$;

create or replace function private.sales_committed(p_organizer_id uuid, p_event_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(pg_catalog.sum(ord.face_value_pesewas), 0)::int
  from public.orders ord
  where ord.organizer_id = p_organizer_id
    and (p_event_id is null or ord.event_id = p_event_id)
    and (
      ord.status = 'paid'
      or (
        ord.status in ('held', 'pending_payment')
        and exists (
          select 1
          from public.ticket_holds h
          where h.id = ord.hold_id
            and h.status = 'active'
            and h.expires_at > pg_catalog.now()
        )
      )
    );
$fn$;

create or replace function private.create_hold(
  p_event_id uuid,
  p_tier_id uuid,
  p_quantity int,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid;
  v_event public.events%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_held int;
  v_paid int;
  v_people int;
  v_quote jsonb;
  v_face int;
  v_cap int;
  v_committed int;
  v_hold_id uuid;
  v_order_id uuid;
  v_expires timestamptz;
  v_total int;
  v_status text;
  v_graduated boolean;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception 'quantity must be between 1 and 10' using errcode = '22023';
  end if;

  select h.id, h.order_id, h.expires_at, o.buyer_total_pesewas, o.status
    into v_hold_id, v_order_id, v_expires, v_total, v_status
  from public.ticket_holds h
  join public.orders o on o.id = h.order_id
  where h.idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'hold_id', v_hold_id, 'order_id', v_order_id,
      'expires_at', v_expires, 'buyer_total_pesewas', v_total, 'status', v_status
    );
  end if;

  select e.organizer_id into v_org from public.events e where e.id = p_event_id;
  if v_org is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  -- Same lock order every time: organiser, then event, then tier.
  perform 1 from public.organizers where id = v_org for update;
  select * into v_event from public.events where id = p_event_id for update;
  select * into v_tier from public.ticket_tiers
    where id = p_tier_id and event_id = p_event_id for update;

  if v_tier.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_event.status <> 'published' or v_event.visibility is null then
    return jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;

  v_people := p_quantity * v_tier.admits_count;
  if v_people > 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_people');
  end if;

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = p_tier_id and h.status = 'active' and h.expires_at > now();

  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = p_tier_id and o.status = 'paid';

  if v_tier.quantity - v_held - v_paid < p_quantity then
    return jsonb_build_object('ok', false, 'error', 'sold_out', 'available', greatest(v_tier.quantity - v_held - v_paid, 0));
  end if;

  v_quote := private.quote_order_fees(jsonb_build_array(jsonb_build_object(
    'unit_price_pesewas', v_tier.price_pesewas,
    'quantity', p_quantity,
    'admits_count', v_tier.admits_count
  )));
  v_face := (v_quote->>'ticket_pesewas')::int;

  v_graduated := private.organiser_graduated(v_org);
  if v_graduated then
    v_cap := coalesce(v_event.sales_cap_pesewas, 1000000);
    v_committed := private.sales_committed(v_org, p_event_id);
  else
    select coalesce(o.sales_cap_pesewas, 300000) into v_cap
    from public.organizers o where o.id = v_org;
    v_committed := private.sales_committed(v_org, null);
  end if;

  if v_face > 0 and v_committed + v_face > coalesce(v_cap, 300000) then
    return jsonb_build_object('ok', false, 'error', 'sales_cap');
  end if;

  insert into public.orders (
    organizer_id, event_id, status, currency,
    ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas,
    face_value_pesewas, idempotency_key
  ) values (
    v_org, p_event_id, 'held', 'GHS',
    v_face,
    (v_quote->>'booking_fee_pesewas')::int,
    (v_quote->>'payment_fee_pesewas')::int,
    (v_quote->>'buyer_total_pesewas')::int,
    v_face, p_idempotency_key
  ) returning id into v_order_id;

  insert into public.ticket_holds (
    event_id, tier_id, quantity, expires_at, status, idempotency_key, order_id
  ) values (
    p_event_id, p_tier_id, p_quantity, now() + interval '10 minutes', 'active',
    p_idempotency_key, v_order_id
  ) returning id, expires_at into v_hold_id, v_expires;

  update public.orders set hold_id = v_hold_id where id = v_order_id;

  insert into public.order_items (
    order_id, tier_id, quantity, unit_price_pesewas, admits_count,
    line_ticket_pesewas, line_booking_fee_pesewas
  ) values (
    v_order_id, p_tier_id, p_quantity, v_tier.price_pesewas, v_tier.admits_count,
    v_face, (v_quote->>'booking_fee_pesewas')::int
  );

  return jsonb_build_object(
    'ok', true, 'replay', false, 'hold_id', v_hold_id, 'order_id', v_order_id,
    'expires_at', v_expires, 'buyer_total_pesewas', (v_quote->>'buyer_total_pesewas')::int,
    'quote', v_quote
  );
exception
  when unique_violation then
    select h.id, h.order_id, h.expires_at, o.buyer_total_pesewas, o.status
      into v_hold_id, v_order_id, v_expires, v_total, v_status
    from public.ticket_holds h
    join public.orders o on o.id = h.order_id
    where h.idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'ok', true, 'replay', true, 'hold_id', v_hold_id, 'order_id', v_order_id,
      'expires_at', v_expires, 'buyer_total_pesewas', v_total, 'status', v_status
    );
end;
$fn$;

create or replace function private.public_event(p_slug text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_event public.events%rowtype;
  v_host text;
  v_tiers jsonb;
  v_cap int;
  v_committed int;
  v_free boolean;
  v_graduated boolean;
  v_blocked boolean;
begin
  select * into v_event from public.events where slug = p_slug;
  if v_event.id is null or v_event.status not in ('published', 'ended', 'cancelled') then
    return pg_catalog.jsonb_build_object('found', false);
  end if;
  if v_event.visibility = 'private' and v_event.private_key is distinct from nullif(p_key, '') then
    return pg_catalog.jsonb_build_object('found', true, 'private', true);
  end if;

  select display_name into v_host from public.organizers where id = v_event.organizer_id;

  v_free := not exists (
    select 1 from public.ticket_tiers t
    where t.event_id = v_event.id and t.price_pesewas > 0
  );
  if v_free then
    v_blocked := false;
  else
    v_graduated := private.organiser_graduated(v_event.organizer_id);
    if v_graduated then
      v_cap := coalesce(v_event.sales_cap_pesewas, 1000000);
      v_committed := private.sales_committed(v_event.organizer_id, v_event.id);
    else
      select coalesce(o.sales_cap_pesewas, 300000) into v_cap
      from public.organizers o where o.id = v_event.organizer_id;
      v_committed := private.sales_committed(v_event.organizer_id, null);
    end if;
    v_blocked := v_committed >= coalesce(v_cap, 300000);
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'price_pesewas', t.price_pesewas,
    'admits_count', t.admits_count,
    'remaining', greatest(
      t.quantity
      - coalesce((
          select pg_catalog.sum(h.quantity) from public.ticket_holds h
          where h.tier_id = t.id and h.status = 'active' and h.expires_at > pg_catalog.now()
        ), 0::bigint)::int
      - coalesce((
          select pg_catalog.sum(oi.quantity) from public.order_items oi
          join public.orders o on o.id = oi.order_id
          where oi.tier_id = t.id and o.status = 'paid'
        ), 0::bigint)::int,
      0)
  ) order by t.sort_order, t.name), '[]'::jsonb)
  into v_tiers
  from public.ticket_tiers t
  where t.event_id = v_event.id;

  return pg_catalog.jsonb_build_object(
    'found', true,
    'private', false,
    'id', v_event.id,
    'slug', v_event.slug,
    'title', v_event.title,
    'venue', v_event.venue_name,
    'description', v_event.description,
    'starts_at', v_event.starts_at,
    'ends_at', v_event.ends_at,
    'host_name', v_host,
    'poster_url', v_event.poster_url,
    'is_example', v_event.is_example,
    'status', v_event.status,
    'whatsapp_sales', v_event.whatsapp_sales,
    'tiers', v_tiers,
    'cap_blocked', v_blocked
  );
end;
$fn$;

create or replace function private.create_payment_attempt(
  p_order_id uuid,
  p_idempotency_key text,
  p_channel text,
  p_network text,
  p_buyer_name text,
  p_buyer_phone text,
  p_buyer_email text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_order public.orders%rowtype;
  v_hold public.ticket_holds%rowtype;
  v_payment public.payments%rowtype;
  v_reference text;
  v_already int;
  v_this int;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_channel not in ('momo', 'card') then
    return jsonb_build_object('ok', false, 'error', 'bad_channel');
  end if;
  if p_buyer_name is null or length(trim(p_buyer_name)) < 1 or length(trim(p_buyer_name)) > 60
     or trim(p_buyer_name) !~ '[[:alnum:]]' then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if p_buyer_phone is null or p_buyer_phone !~ '^\+233[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;
  if p_buyer_email is null or position('@' in p_buyer_email) < 2 then
    return jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_order.buyer_total_pesewas = 0 then
    return jsonb_build_object('ok', false, 'error', 'use_free_claim');
  end if;

  select * into v_payment from public.payments
    where order_id = p_order_id and status = 'pending'
    order by created_at desc limit 1;
  if v_payment.id is not null then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'reference', v_payment.reference,
      'amount_pesewas', v_payment.amount_pesewas, 'channel', v_payment.channel
    );
  end if;

  select * into v_payment from public.payments where idempotency_key = p_idempotency_key;
  if v_payment.id is not null then
    return jsonb_build_object(
      'ok', true, 'replay', true, 'reference', v_payment.reference,
      'amount_pesewas', v_payment.amount_pesewas, 'channel', v_payment.channel
    );
  end if;

  select * into v_hold from public.ticket_holds where id = v_order.hold_id;
  if v_hold.id is null or v_hold.status <> 'active' or v_hold.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'hold_expired');
  end if;

  perform 1 from public.events where id = v_order.event_id for update;
  select coalesce(pg_catalog.sum(oi.quantity * oi.admits_count), 0)::int into v_already
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.event_id = v_order.event_id
    and o.id <> v_order.id
    and o.buyer_phone = p_buyer_phone
    and o.status in ('paid', 'pending_payment');
  select coalesce(pg_catalog.sum(oi.quantity * oi.admits_count), 0)::int into v_this
  from public.order_items oi
  where oi.order_id = v_order.id;
  if coalesce(v_already, 0) + coalesce(v_this, 0) > 10 then
    return jsonb_build_object('ok', false, 'error', 'phone_limit');
  end if;

  v_reference := 'mt_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.payments (
    order_id, organizer_id, reference, idempotency_key, status, amount_pesewas,
    currency, channel, network, provider
  ) values (
    v_order.id, v_order.organizer_id, v_reference, p_idempotency_key, 'pending',
    v_order.buyer_total_pesewas, 'GHS', p_channel, p_network, 'paystack'
  );

  update public.orders set
    status = 'pending_payment',
    buyer_name = trim(p_buyer_name),
    buyer_phone = p_buyer_phone,
    buyer_email = lower(trim(p_buyer_email))
  where id = v_order.id;

  return jsonb_build_object(
    'ok', true, 'replay', false, 'reference', v_reference,
    'amount_pesewas', v_order.buyer_total_pesewas, 'currency', 'GHS', 'channel', p_channel
  );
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

create or replace function public.organizer_limit_meter(
  p_organizer_id uuid,
  p_event_id uuid default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_graduated boolean;
  v_used int;
  v_cap int;
begin
  if (select auth.uid()) is not null
     and p_organizer_id not in (select private.organizer_ids_for_profile())
     and not private.is_platform_admin()
  then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  v_graduated := private.organiser_graduated(p_organizer_id);
  if v_graduated and p_event_id is not null then
    v_used := private.sales_committed(p_organizer_id, p_event_id);
    select coalesce(e.sales_cap_pesewas, 1000000) into v_cap
    from public.events e
    where e.id = p_event_id and e.organizer_id = p_organizer_id;
    v_cap := coalesce(v_cap, 1000000);
  else
    v_used := private.sales_committed(p_organizer_id, null);
    select coalesce(o.sales_cap_pesewas, 300000) into v_cap
    from public.organizers o where o.id = p_organizer_id;
    v_cap := coalesce(v_cap, 300000);
  end if;

  return pg_catalog.jsonb_build_object(
    'used_pesewas', coalesce(v_used, 0),
    'cap_pesewas', v_cap,
    'over', coalesce(v_used, 0) > v_cap,
    'graduated', v_graduated
  );
end;
$fn$;

revoke all on function private.protect_organizer_caps() from public, anon, authenticated;
revoke all on function private.protect_event_sales_cap() from public, anon, authenticated;
revoke all on function private.organiser_graduated(uuid) from public, anon, authenticated;
revoke all on function private.sales_committed(uuid, uuid) from public, anon, authenticated;
revoke all on function public.clean_event_block(uuid) from public, anon, authenticated;
revoke all on function public.submit_limit_request(uuid, int, text) from public, anon;
revoke all on function public.decide_limit_request(uuid, boolean) from public, anon;
revoke all on function public.organizer_limit_meter(uuid, uuid) from public, anon;

grant execute on function public.submit_limit_request(uuid, int, text) to authenticated, service_role;
grant execute on function public.decide_limit_request(uuid, boolean) to authenticated, service_role;
grant execute on function public.organizer_limit_meter(uuid, uuid) to authenticated, service_role;
grant execute on function public.clean_event_block(uuid) to service_role;
