-- Grants, a per-phone lease, and an outbox lease for WhatsApp checkout.
-- The earlier session table was created after the blanket service_role grant, so it had none.

alter table public.whatsapp_sessions
  add column if not exists version int not null default 0,
  add column if not exists lease_owner text,
  add column if not exists lease_expires_at timestamptz;

grant select, insert, update on table public.whatsapp_sessions to service_role;

create unique index if not exists outbox_whatsapp_inbound_part
  on public.outbox_messages ((payload->>'inbound_id'), (payload->>'part'))
  where channel = 'whatsapp' and payload ? 'inbound_id';

create or replace function private.claim_whatsapp_session(p_phone text, p_owner text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_state jsonb;
  v_version int;
  v_lease timestamptz;
  v_owner text;
  v_fresh jsonb;
begin
  if p_phone is null or length(p_phone) < 8 or length(p_phone) > 20 or p_owner is null or length(p_owner) < 8 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;

  select state, version, lease_expires_at, lease_owner
    into v_state, v_version, v_lease, v_owner
  from public.whatsapp_sessions
  where phone = p_phone
  for update;

  v_fresh := pg_catalog.jsonb_build_object(
    'phone', p_phone,
    'optedIn', false,
    'stopped', false,
    'step', 'consent'
  );

  if not found then
    begin
      insert into public.whatsapp_sessions (phone, state, version, lease_owner, lease_expires_at, updated_at)
      values (p_phone, v_fresh, 1, p_owner, pg_catalog.now() + interval '20 seconds', pg_catalog.now());
    exception
      when unique_violation then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'busy');
    end;
    return pg_catalog.jsonb_build_object('ok', true, 'version', 1, 'state', v_fresh);
  end if;

  if v_lease is not null and v_lease > pg_catalog.now() and v_owner is distinct from p_owner then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'busy');
  end if;

  update public.whatsapp_sessions
     set lease_owner = p_owner,
         lease_expires_at = pg_catalog.now() + interval '20 seconds',
         updated_at = pg_catalog.now()
   where phone = p_phone;

  return pg_catalog.jsonb_build_object('ok', true, 'version', v_version, 'state', v_state);
end;
$$;

create or replace function private.save_whatsapp_session(p_phone text, p_state jsonb, p_version int, p_owner text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_version int;
begin
  update public.whatsapp_sessions
     set state = p_state,
         version = version + 1,
         lease_owner = null,
         lease_expires_at = null,
         updated_at = pg_catalog.now()
   where phone = p_phone
     and version = p_version
     and lease_owner = p_owner
  returning version into v_version;

  if v_version is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'conflict');
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'version', v_version);
end;
$$;

create or replace function private.enqueue_whatsapp_replies(p_inbound_id text, p_to text, p_messages jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_inbound_id is null or length(p_inbound_id) < 8 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_id');
  end if;

  if exists (
    select 1 from public.outbox_messages
     where channel = 'whatsapp' and payload->>'inbound_id' = p_inbound_id
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true);
  end if;

  begin
    insert into public.outbox_messages (channel, template_id, payload, status)
    select
      'whatsapp',
      coalesce(item.value->>'template', 'wa_review'),
      pg_catalog.jsonb_build_object(
        'inbound_id', p_inbound_id,
        'part', item.ordinality - 1,
        'to', p_to,
        'body', coalesce(item.value->>'text', ''),
        'message', item.value
      ),
      'pending'
    from pg_catalog.jsonb_array_elements(coalesce(p_messages, '[]'::jsonb)) with ordinality as item(value, ordinality);
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', true, 'replay', true);
  end;

  return pg_catalog.jsonb_build_object('ok', true, 'replay', false);
end;
$$;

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

create or replace function private.finish_whatsapp_outbox(p_id uuid, p_ok boolean, p_owner text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_ok then
    update public.outbox_messages
       set status = 'sent', lease_owner = null, lease_expires_at = null
     where id = p_id and lease_owner = p_owner and status = 'leased';
  else
    update public.outbox_messages
       set tries = tries + 1
     where id = p_id and lease_owner = p_owner and status = 'leased';
  end if;
end;
$$;

create or replace function private.queue_whatsapp_hold_warnings(p_now timestamptz)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_now, pg_catalog.now());
  v_phone text;
  v_state jsonb;
  v_count int := 0;
  v_body text := 'About 2 minutes left on this hold. Reply PAY to keep the tickets.';
begin
  for v_phone, v_state in
    select phone, state
      from public.whatsapp_sessions
     where state->>'step' in ('review', 'network', 'wait')
       and coalesce(state->>'holdWarned', 'false') is distinct from 'true'
       and (lease_expires_at is null or lease_expires_at < v_now)
       and state->>'expiresAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
       and (state->>'expiresAt')::timestamptz > v_now
       and (state->>'expiresAt')::timestamptz <= v_now + interval '2 minutes'
       for update skip locked
  loop
    update public.whatsapp_sessions
       set state = state || pg_catalog.jsonb_build_object('holdWarned', true),
           updated_at = pg_catalog.now()
     where phone = v_phone;

    insert into public.outbox_messages (channel, template_id, payload, status)
    select 'whatsapp', 'wa_hold_ending',
      pg_catalog.jsonb_build_object(
        'to', v_phone,
        'body', v_body,
        'expires_at', v_state->>'expiresAt',
        'message', pg_catalog.jsonb_build_object('text', v_body, 'template', 'wa_hold_ending')
      ),
      'pending'
     where not exists (
       select 1 from public.outbox_messages as existing
        where existing.channel = 'whatsapp'
          and existing.template_id = 'wa_hold_ending'
          and existing.payload->>'to' = v_phone
          and existing.payload->>'expires_at' = v_state->>'expiresAt'
     );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function private.note_whatsapp_rate_limit(p_phone text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_body text := 'You''re sending messages too quickly. Wait a few minutes, then try again.';
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('wa-rate-' || p_phone)::bigint);
  if exists (
    select 1 from public.outbox_messages
     where channel = 'whatsapp'
       and template_id = 'wa_rate_limit'
       and payload->>'to' = p_phone
       and created_at > pg_catalog.now() - interval '10 minutes'
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'sent', false);
  end if;

  insert into public.outbox_messages (channel, template_id, payload, status)
  values (
    'whatsapp',
    'wa_rate_limit',
    pg_catalog.jsonb_build_object(
      'to', p_phone,
      'body', v_body,
      'message', pg_catalog.jsonb_build_object('text', v_body, 'template', 'wa_rate_limit')
    ),
    'pending'
  );
  return pg_catalog.jsonb_build_object('ok', true, 'sent', true);
end;
$$;

create or replace function private.release_whatsapp_inbox(p_message_id text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.inbox_events
   where provider = 'whatsapp' and provider_event_id = p_message_id;
end;
$$;

create or replace function public.claim_whatsapp_session(p_phone text, p_owner text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_whatsapp_session(p_phone, p_owner);
$$;

create or replace function public.save_whatsapp_session(p_phone text, p_state jsonb, p_version int, p_owner text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.save_whatsapp_session(p_phone, p_state, p_version, p_owner);
$$;

create or replace function public.enqueue_whatsapp_replies(p_inbound_id text, p_to text, p_messages jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.enqueue_whatsapp_replies(p_inbound_id, p_to, p_messages);
$$;

create or replace function public.claim_whatsapp_outbox(p_limit int, p_owner text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_whatsapp_outbox(p_limit, p_owner);
$$;

create or replace function public.finish_whatsapp_outbox(p_id uuid, p_ok boolean, p_owner text)
returns void language sql security invoker set search_path = '' as $$
  select private.finish_whatsapp_outbox(p_id, p_ok, p_owner);
$$;

create or replace function public.queue_whatsapp_hold_warnings(p_now timestamptz)
returns int language sql security invoker set search_path = '' as $$
  select private.queue_whatsapp_hold_warnings(p_now);
$$;

create or replace function public.note_whatsapp_rate_limit(p_phone text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.note_whatsapp_rate_limit(p_phone);
$$;

create or replace function public.release_whatsapp_inbox(p_message_id text)
returns void language sql security invoker set search_path = '' as $$
  select private.release_whatsapp_inbox(p_message_id);
$$;

revoke all on function private.claim_whatsapp_session(text, text) from public, anon, authenticated;
revoke all on function private.save_whatsapp_session(text, jsonb, int, text) from public, anon, authenticated;
revoke all on function private.enqueue_whatsapp_replies(text, text, jsonb) from public, anon, authenticated;
revoke all on function private.claim_whatsapp_outbox(int, text) from public, anon, authenticated;
revoke all on function private.finish_whatsapp_outbox(uuid, boolean, text) from public, anon, authenticated;
revoke all on function private.queue_whatsapp_hold_warnings(timestamptz) from public, anon, authenticated;
revoke all on function private.note_whatsapp_rate_limit(text) from public, anon, authenticated;
revoke all on function private.release_whatsapp_inbox(text) from public, anon, authenticated;

revoke all on function public.claim_whatsapp_session(text, text) from public, anon, authenticated;
revoke all on function public.save_whatsapp_session(text, jsonb, int, text) from public, anon, authenticated;
revoke all on function public.enqueue_whatsapp_replies(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.claim_whatsapp_outbox(int, text) from public, anon, authenticated;
revoke all on function public.finish_whatsapp_outbox(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.queue_whatsapp_hold_warnings(timestamptz) from public, anon, authenticated;
revoke all on function public.note_whatsapp_rate_limit(text) from public, anon, authenticated;
revoke all on function public.release_whatsapp_inbox(text) from public, anon, authenticated;

grant execute on function private.claim_whatsapp_session(text, text) to service_role;
grant execute on function private.save_whatsapp_session(text, jsonb, int, text) to service_role;
grant execute on function private.enqueue_whatsapp_replies(text, text, jsonb) to service_role;
grant execute on function private.claim_whatsapp_outbox(int, text) to service_role;
grant execute on function private.finish_whatsapp_outbox(uuid, boolean, text) to service_role;
grant execute on function private.queue_whatsapp_hold_warnings(timestamptz) to service_role;
grant execute on function private.note_whatsapp_rate_limit(text) to service_role;
grant execute on function private.release_whatsapp_inbox(text) to service_role;

grant execute on function public.claim_whatsapp_session(text, text) to service_role;
grant execute on function public.save_whatsapp_session(text, jsonb, int, text) to service_role;
grant execute on function public.enqueue_whatsapp_replies(text, text, jsonb) to service_role;
grant execute on function public.claim_whatsapp_outbox(int, text) to service_role;
grant execute on function public.finish_whatsapp_outbox(uuid, boolean, text) to service_role;
grant execute on function public.queue_whatsapp_hold_warnings(timestamptz) to service_role;
grant execute on function public.note_whatsapp_rate_limit(text) to service_role;
grant execute on function public.release_whatsapp_inbox(text) to service_role;
