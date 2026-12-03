-- Hosted Supabase keeps pgcrypto in extensions. An empty search_path
-- cannot see public.gen_random_bytes, public.digest, or public.hmac.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- IF NOT EXISTS does not move pgcrypto that an earlier migration already installed elsewhere.
do $$
declare
  installed_schema name;
begin
  select n.nspname
    into installed_schema
    from pg_extension as e
    join pg_namespace as n on n.oid = e.extnamespace
   where e.extname = 'pgcrypto';
  if installed_schema is distinct from 'extensions' then
    raise exception 'pgcrypto must be installed in schema extensions (found %)', coalesce(installed_schema, 'none');
  end if;
end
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

  v_bytes := extensions.gen_random_bytes(4);
  v_code := pg_catalog.lpad((pg_catalog.mod(
    pg_catalog.get_byte(v_bytes, 0)::bigint * 16777216
    + pg_catalog.get_byte(v_bytes, 1)::bigint * 65536
    + pg_catalog.get_byte(v_bytes, 2)::bigint * 256
    + pg_catalog.get_byte(v_bytes, 3)::bigint,
    1000000::bigint
  ))::text, 6, '0');
  v_salt := pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_salt || ':' || v_code, 'utf8'), 'sha256'), 'hex');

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
    extensions.digest(pg_catalog.convert_to(v_token.code_salt || ':' || p_code, 'utf8'), 'sha256'),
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
      and t.action = 'cancel_event'
      and t.event_id = p_event_id
      and t.created_at > pg_catalog.now() - interval '60 seconds'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  v_bytes := extensions.gen_random_bytes(4);
  v_code := pg_catalog.lpad((pg_catalog.mod(
    pg_catalog.get_byte(v_bytes, 0)::bigint * 16777216
    + pg_catalog.get_byte(v_bytes, 1)::bigint * 65536
    + pg_catalog.get_byte(v_bytes, 2)::bigint * 256
    + pg_catalog.get_byte(v_bytes, 3)::bigint,
    1000000::bigint
  ))::text, 6, '0');
  v_salt := pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_salt || ':' || v_code, 'utf8'), 'sha256'), 'hex');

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
      extensions.digest(pg_catalog.convert_to(v_token.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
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
        extensions.digest(pg_catalog.convert_to(v_other.code_salt || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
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

create or replace function private.sync_gate_scans(p_session_hash text, p_body jsonb, p_proof_key text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_link uuid;
  v_event uuid;
  v_revoked timestamptz;
  v_expires timestamptz;
  v_bound text;
  v_redeemed timestamptz;
  v_starts timestamptz;
  v_ends timestamptz;
  v_scan jsonb;
  v_count int;
  v_token text;
  v_ticket uuid;
  v_winner uuid;
  v_client text;
  v_method text;
  v_verdict text;
  v_reason text;
  v_key text;
  v_sig text;
  v_counts_text text;
  v_canonical text;
  v_proof_ok boolean;
  v_time_ok boolean;
  v_voided timestamptz;
  v_scanned timestamptz;
  v_counts boolean;
begin
  select link.id, link.event_id, link.revoked_at, link.expires_at
    into v_link, v_event, v_revoked, v_expires
  from public.gate_link_secrets as secret
  join public.gate_links as link on link.id = secret.gate_link_id
  where secret.session_hash = p_session_hash
  for update of link;
  if v_link is null or v_revoked is not null or (v_expires is not null and v_expires <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  select secret.device_hash, secret.redeemed_at into v_bound, v_redeemed
  from public.gate_link_secrets as secret
  where secret.gate_link_id = v_link;
  if v_bound is null or v_bound is distinct from coalesce(p_body ->> 'deviceHash', '') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_device');
  end if;
  select starts_at, ends_at into v_starts, v_ends from public.events where id = v_event;
  if v_ends is not null and v_ends + interval '24 hours' <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  v_count := pg_catalog.jsonb_array_length(coalesce(p_body -> 'scans', '[]'::jsonb));
  if v_count > 100 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  v_key := coalesce(nullif(p_proof_key, ''), current_setting('myticket.gate_proof_key', true));

  for v_scan in select value from pg_catalog.jsonb_array_elements(coalesce(p_body -> 'scans', '[]'::jsonb))
  loop
    v_client := v_scan ->> 'clientScanId';
    v_token := v_scan ->> 'token';
    v_method := v_scan ->> 'method';
    if v_client is null or length(v_client) < 4 or length(v_client) > 80 then
      continue;
    end if;
    if v_method not in ('qr', 'backup', 'name') then
      v_method := 'name';
    end if;
    v_ticket := null;
    v_voided := null;
    select id, voided_at into v_ticket, v_voided
    from public.tickets
    where public_token = v_token and event_id = v_event;
    begin
      v_scanned := nullif(v_scan ->> 'scannedAt', '')::timestamptz;
    exception when others then
      v_scanned := null;
    end;
    v_time_ok := v_scanned is not null
      and (v_redeemed is null or v_scanned >= v_redeemed)
      and v_scanned <= pg_catalog.now() + interval '2 minutes'
      and (v_starts is null or v_scanned >= v_starts)
      and (v_ends is null or v_scanned <= v_ends + interval '24 hours');
    v_sig := case when coalesce(v_scan ->> 'signatureOk', '') = 'true' then 'true' else 'false' end;
    v_counts_text := case when coalesce(v_scan ->> 'countsAsQr', '') = 'true' then 'true' else 'false' end;
    v_canonical := v_client || '|' || coalesce(v_token, '') || '|' || v_method || '|' || v_sig || '|' || coalesce(v_scan ->> 'scannedAt', '') || '|' || v_counts_text;
    v_proof_ok := v_key is not null and v_key <> '' and coalesce(v_scan ->> 'proof', '') <> ''
      and v_scan ->> 'proof' = pg_catalog.encode(extensions.hmac(pg_catalog.convert_to(v_canonical, 'UTF8'), pg_catalog.convert_to(v_key, 'UTF8'), 'sha256'), 'hex');
    v_counts := false;
    v_verdict := 'invalid';
    v_reason := pg_catalog.left(coalesce(v_scan ->> 'reason', ''), 80);
    if not v_time_ok and v_reason = '' then
      v_reason := case
        when v_scanned is null then 'Unreadable scan time'
        when v_redeemed is not null and v_scanned < v_redeemed then 'Before this phone opened the list'
        when v_scanned > pg_catalog.now() + interval '2 minutes' then 'After the server clock'
        else 'Outside the event'
      end;
    end if;
    if v_proof_ok and v_ticket is not null and v_voided is null and v_time_ok then
      if v_method = 'qr' and v_sig = 'true' and v_counts_text = 'true' then
        v_verdict := 'valid';
        v_counts := true;
      elsif v_method = 'backup' and v_sig = 'false' and v_counts_text = 'false' then
        v_verdict := 'valid';
      elsif v_method = 'name' and v_sig = 'false' and v_counts_text = 'false' then
        v_verdict := 'valid';
      end if;
    end if;
    insert into public.ticket_scans (
      ticket_id, gate_link_id, client_scan_id, method, verdict, reason,
      admitted, counts_as_qr, conflict, scanned_at, device_label
    ) values (
      v_ticket, v_link, v_client, v_method, v_verdict, v_reason,
      false, false, false,
      case when v_time_ok then v_scanned else null end,
      pg_catalog.left(coalesce(v_scan ->> 'deviceLabel', ''), 40)
    ) on conflict (gate_link_id, client_scan_id) do nothing;
  end loop;

  for v_token in
    select distinct value ->> 'token'
    from pg_catalog.jsonb_array_elements(coalesce(p_body -> 'scans', '[]'::jsonb))
  loop
    select id into v_ticket from public.tickets where public_token = v_token and event_id = v_event;
    if v_ticket is null then
      continue;
    end if;
    perform 1 from public.tickets where id = v_ticket for update;
    update public.ticket_scans
       set admitted = false, counts_as_qr = false, conflict = false
     where ticket_id = v_ticket;
    select id into v_winner
    from public.ticket_scans
    where ticket_id = v_ticket and verdict = 'valid'
    order by scanned_at asc nulls last, receive_seq asc nulls last
    limit 1;
    if v_winner is not null then
      update public.ticket_scans
         set admitted = true,
             counts_as_qr = method = 'qr',
             conflict = false
       where id = v_winner;
      update public.ticket_scans
         set conflict = true
       where ticket_id = v_ticket and verdict = 'valid' and id <> v_winner;
    end if;
  end loop;

  if p_body ? 'lock' then
    update public.gate_link_secrets
       set wrong_count = greatest(wrong_count, coalesce((p_body -> 'lock' ->> 'wrong')::int, 0)),
           locked_until = case
             when greatest(wrong_count, coalesce((p_body -> 'lock' ->> 'wrong')::int, 0)) >= 5
               then coalesce(locked_until, pg_catalog.now() + interval '5 minutes')
             else locked_until
           end
     where gate_link_id = v_link;
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'scans', (
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'clientScanId', scan.client_scan_id,
      'admitted', scan.admitted,
      'conflict', scan.conflict,
      'verdict', scan.verdict,
      'reason', scan.reason,
      'scannedAt', scan.scanned_at
    )), '[]'::jsonb)
    from public.ticket_scans as scan
    where scan.gate_link_id = v_link
      and scan.client_scan_id in (
        select value ->> 'clientScanId'
        from pg_catalog.jsonb_array_elements(coalesce(p_body -> 'scans', '[]'::jsonb))
      )
  ));
end;
$$;

revoke all on function public.request_date_change_code(uuid) from public;
grant execute on function public.request_date_change_code(uuid) to anon, authenticated, service_role;

revoke all on function public.request_cancel_code(uuid) from public, anon;
grant execute on function public.request_cancel_code(uuid) to authenticated, service_role;

revoke all on function public.cancel_event(uuid, text, text) from public, anon;
grant execute on function public.cancel_event(uuid, text, text) to authenticated, service_role;

revoke all on function public.change_event_date(uuid, text, timestamptz, timestamptz) from public;
grant execute on function public.change_event_date(uuid, text, timestamptz, timestamptz) to anon, authenticated, service_role;

revoke all on function private.sync_gate_scans(text, jsonb, text) from public, anon, authenticated;
grant execute on function private.sync_gate_scans(text, jsonb, text) to service_role;
