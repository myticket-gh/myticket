-- Slice 2 tickets. New migration only: do not edit one that already ran.
-- service_role is the only role that can read ciphertext or call these functions.
-- Guests open a ticket through the service-role pass route, which checks the unguessable token.

alter table public.tickets
  add column if not exists seq int,
  add column if not exists event_id uuid,
  add column if not exists tier_id uuid,
  add column if not exists holder_name text,
  add column if not exists public_token text,
  add column if not exists public_key text,
  add column if not exists private_key_ciphertext text,
  add column if not exists key_id text,
  add column if not exists backup_ciphertext text,
  add column if not exists revocation int not null default 0,
  add column if not exists fixed_qr boolean not null default false,
  add column if not exists issued_at timestamptz not null default now();

alter table public.tickets
  drop constraint if exists tickets_token_len;
alter table public.tickets
  add constraint tickets_token_len check (public_token is null or length(public_token) >= 16);

create unique index if not exists tickets_order_seq_uidx
  on public.tickets (order_id, seq) where seq is not null;
create unique index if not exists tickets_public_token_uidx
  on public.tickets (public_token) where public_token is not null;

comment on column public.tickets.private_key_ciphertext is
  'AES-GCM ciphertext of this ticket''s Ed25519 seed. The wrapping key lives only in env.';
comment on column public.tickets.backup_ciphertext is
  'AES-GCM ciphertext of the 8-character backup code. Organisers do not get this column.';

revoke select, insert, update, delete on public.tickets from anon, authenticated;

drop policy if exists tickets_deny_anon on public.tickets;
create policy tickets_deny_anon on public.tickets
  for all to anon using (false) with check (false);

create table if not exists public.ticket_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  contact text not null,
  code_hash text not null,
  channel text not null,
  expires_at timestamptz not null,
  tries int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.ticket_recovery_codes enable row level security;
revoke all on public.ticket_recovery_codes from public, anon, authenticated;
grant select, insert, update on public.ticket_recovery_codes to service_role;

drop policy if exists ticket_recovery_deny_anon on public.ticket_recovery_codes;
create policy ticket_recovery_deny_anon on public.ticket_recovery_codes
  for all to anon using (false) with check (false);
drop policy if exists ticket_recovery_deny_auth on public.ticket_recovery_codes;
create policy ticket_recovery_deny_auth on public.ticket_recovery_codes
  for all to authenticated using (false) with check (false);

create unique index if not exists outbox_ticket_once
  on public.outbox_messages (channel, template_id, (payload->>'order_id'))
  where template_id in ('ticket_confirmation', 'day_of_nudge')
    and payload ? 'order_id';

create or replace function private.order_for_ticket_issue(p_reference text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_event public.events%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_id text;
begin
  if p_reference is null or length(p_reference) < 8 or length(p_reference) > 80 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  if p_reference like 'free_%' then
    v_id := substring(p_reference from 6);
    if v_id !~ '^[0-9a-fA-F-]{36}$' then
      return pg_catalog.jsonb_build_object('ok', false);
    end if;
    select * into v_order from public.orders where id = v_id::uuid;
  else
    select o.* into v_order
      from public.payments as payment
      join public.orders as o on o.id = payment.order_id
     where payment.reference = p_reference
     limit 1;
  end if;

  if v_order.id is null or v_order.status is distinct from 'paid' then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  select * into v_item from public.order_items where order_id = v_order.id limit 1;
  if v_item.id is null then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  select * into v_event from public.events where id = v_order.event_id;
  select * into v_tier from public.ticket_tiers where id = v_item.tier_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'event_id', v_order.event_id,
    'tier_id', v_item.tier_id,
    'quantity', v_item.quantity,
    'admits_count', v_item.admits_count,
    'buyer_name', v_order.buyer_name,
    'buyer_email', v_order.buyer_email,
    'buyer_phone', v_order.buyer_phone,
    'title', v_event.title,
    'venue', v_event.venue_name,
    'starts_at', v_event.starts_at,
    'ends_at', v_event.ends_at,
    'fixed_qr', v_event.fixed_qr,
    'tier_name', v_tier.name,
    'slug', v_event.slug
  );
end;
$$;

create or replace function private.insert_issued_ticket(
  p_order_id uuid,
  p_seq int,
  p_event_id uuid,
  p_tier_id uuid,
  p_holder_name text,
  p_public_token text,
  p_public_key text,
  p_private_ciphertext text,
  p_key_id text,
  p_backup_ciphertext text,
  p_fixed_qr boolean
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_row public.tickets%rowtype;
begin
  if p_public_token is null or length(p_public_token) < 16 or p_seq is null or p_seq < 0 or p_seq > 9 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  select status into v_status from public.orders where id = p_order_id;
  if v_status is distinct from 'paid' then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  insert into public.tickets (
    order_id, seq, event_id, tier_id, holder_name, public_token, public_key,
    private_key_ciphertext, key_id, backup_ciphertext, fixed_qr, revocation
  ) values (
    p_order_id, p_seq, p_event_id, p_tier_id, p_holder_name, p_public_token, p_public_key,
    p_private_ciphertext, p_key_id, p_backup_ciphertext, coalesce(p_fixed_qr, false), 0
  )
  returning * into v_row;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'replay', false,
    'seq', v_row.seq,
    'public_token', v_row.public_token,
    'holder_name', v_row.holder_name,
    'public_key', v_row.public_key,
    'private_ciphertext', v_row.private_key_ciphertext,
    'backup_ciphertext', v_row.backup_ciphertext,
    'key_id', v_row.key_id,
    'revocation', v_row.revocation,
    'fixed_qr', v_row.fixed_qr
  );
exception
  when unique_violation then
    select * into v_row from public.tickets where order_id = p_order_id and seq = p_seq;
    if v_row.id is null then
      return pg_catalog.jsonb_build_object('ok', false);
    end if;
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'replay', true,
      'seq', v_row.seq,
      'public_token', v_row.public_token,
      'holder_name', v_row.holder_name,
      'public_key', v_row.public_key,
      'private_ciphertext', v_row.private_key_ciphertext,
      'backup_ciphertext', v_row.backup_ciphertext,
      'key_id', v_row.key_id,
      'revocation', v_row.revocation,
      'fixed_qr', v_row.fixed_qr
    );
end;
$$;

create or replace function private.list_issued_tickets(p_order_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'seq', ticket.seq,
    'public_token', ticket.public_token,
    'holder_name', ticket.holder_name,
    'public_key', ticket.public_key,
    'private_ciphertext', ticket.private_key_ciphertext,
    'backup_ciphertext', ticket.backup_ciphertext,
    'key_id', ticket.key_id,
    'revocation', ticket.revocation,
    'fixed_qr', ticket.fixed_qr
  ) order by ticket.seq), '[]'::jsonb)
  from public.tickets as ticket
  where ticket.order_id = p_order_id and ticket.seq is not null;
$$;

create or replace function private.ticket_verify_material(p_token text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'public_key', ticket.public_key,
    'revocation', ticket.revocation,
    'fixed_qr', ticket.fixed_qr,
    'holder_name', ticket.holder_name
  )
  from public.tickets as ticket
  where ticket.public_token = p_token
  limit 1;
$$;

create or replace function private.enqueue_outbox(p_channel text, p_template text, p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_channel is null or p_template is null or p_payload is null then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  insert into public.outbox_messages (channel, template_id, payload, status)
  values (p_channel, p_template, p_payload, 'pending');
  return pg_catalog.jsonb_build_object('ok', true, 'replay', false);
exception
  when unique_violation then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true);
end;
$$;

create or replace function private.claim_email_outbox(p_limit int, p_owner text)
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
     where channel = 'email'
       and status = 'pending'
       and (next_try_at is null or next_try_at <= pg_catalog.now())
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

create or replace function private.finish_email_outbox(p_id uuid, p_ok boolean, p_owner text)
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

create or replace function private.queue_day_of_nudges()
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int := 0;
  v_order record;
  v_body text;
begin
  for v_order in
    select o.id, o.buyer_email, o.buyer_phone, e.title,
           coalesce(payment.reference, 'free_' || o.id::text) as reference
      from public.orders as o
      join public.events as e on e.id = o.event_id
      left join lateral (
        select reference
          from public.payments
         where order_id = o.id and status = 'verified'
         order by verified_at desc nulls last
         limit 1
      ) as payment on true
     where o.status = 'paid'
       and e.starts_at is not null
       and (e.starts_at at time zone 'Africa/Accra')::date = (pg_catalog.now() at time zone 'Africa/Accra')::date
  loop
    v_body := 'Today is ' || coalesce(v_order.title, 'your event')
      || '. Open your ticket once while you have internet: /c/' || v_order.reference
      || '. This is not a QR code.';

    if v_order.buyer_email is not null and length(v_order.buyer_email) > 3 then
      begin
        insert into public.outbox_messages (channel, template_id, payload, status)
        values (
          'email',
          'day_of_nudge',
          pg_catalog.jsonb_build_object(
            'order_id', v_order.id,
            'to', v_order.buyer_email,
            'subject', 'Today: ' || coalesce(v_order.title, 'your event'),
            'text', v_body || ' Add the ticket page to your home screen so it stays on your phone.',
            'reference', v_order.reference
          ),
          'pending'
        );
        v_count := v_count + 1;
      exception
        when unique_violation then
          perform 1;
      end;
    end if;

    if v_order.buyer_phone is not null and not exists (
      select 1 from public.whatsapp_sessions as session
       where session.phone = v_order.buyer_phone
         and coalesce(session.state->>'stopped', 'false') = 'true'
    ) then
      begin
        insert into public.outbox_messages (channel, template_id, payload, status)
        values (
          'whatsapp',
          'day_of_nudge',
          pg_catalog.jsonb_build_object(
            'order_id', v_order.id,
            'to', v_order.buyer_phone,
            'body', v_body,
            'reference', v_order.reference
          ),
          'pending'
        );
        v_count := v_count + 1;
      exception
        when unique_violation then
          perform 1;
      end;
    end if;
  end loop;

  return v_count;
end;
$$;

create or replace function private.save_recovery_code(p_contact text, p_channel text, p_code_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_contact is null or length(p_contact) < 3 or p_code_hash is null or length(p_code_hash) < 32 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  update public.ticket_recovery_codes
     set expires_at = pg_catalog.now()
   where contact = p_contact and expires_at > pg_catalog.now();
  insert into public.ticket_recovery_codes (contact, code_hash, channel, expires_at)
  values (p_contact, p_code_hash, p_channel, pg_catalog.now() + interval '10 minutes');
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

create or replace function private.match_recovery_code(p_contact text, p_code_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.ticket_recovery_codes%rowtype;
  v_links jsonb;
begin
  select * into v_row
    from public.ticket_recovery_codes
   where contact = p_contact and expires_at > pg_catalog.now()
   order by created_at desc
   limit 1
   for update;

  if v_row.id is null or v_row.tries >= 5 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  if v_row.code_hash is distinct from p_code_hash then
    update public.ticket_recovery_codes set tries = tries + 1 where id = v_row.id;
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  update public.ticket_recovery_codes set expires_at = pg_catalog.now() where id = v_row.id;

  select coalesce(pg_catalog.jsonb_agg(item.reference), '[]'::jsonb) into v_links
    from (
      select coalesce(payment.reference, 'free_' || o.id::text) as reference
        from public.orders as o
        left join lateral (
          select reference from public.payments
           where order_id = o.id and status = 'verified'
           limit 1
        ) as payment on true
       where o.status = 'paid'
         and (o.buyer_phone = p_contact or lower(o.buyer_email) = p_contact)
    ) as item;

  return pg_catalog.jsonb_build_object('ok', true, 'links', coalesce(v_links, '[]'::jsonb));
end;
$$;

create or replace function private.contact_has_tickets(p_contact text)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select exists (
    select 1
      from public.orders as o
     where o.status = 'paid'
       and (o.buyer_phone = p_contact or lower(o.buyer_email) = p_contact)
  );
$$;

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
    'private_ciphertext', ticket.private_key_ciphertext,
    'backup_ciphertext', ticket.backup_ciphertext,
    'key_id', ticket.key_id,
    'revocation', ticket.revocation
  )
  from public.tickets as ticket
  join public.orders as o on o.id = ticket.order_id
  join public.events as e on e.id = o.event_id
  left join public.ticket_tiers as tier on tier.id = ticket.tier_id
  left join lateral (
    select reference from public.payments
     where order_id = o.id and status = 'verified'
     limit 1
  ) as payment on true
  where ticket.public_token = p_token
    and o.status = 'paid'
  limit 1;
$$;

create or replace function public.contact_has_tickets(p_contact text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.contact_has_tickets(p_contact); $$;

create or replace function public.pass_for_token(p_token text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.pass_for_token(p_token); $$;

create or replace function public.order_for_ticket_issue(p_reference text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.order_for_ticket_issue(p_reference); $$;

create or replace function public.insert_issued_ticket(
  p_order_id uuid, p_seq int, p_event_id uuid, p_tier_id uuid, p_holder_name text,
  p_public_token text, p_public_key text, p_private_ciphertext text, p_key_id text,
  p_backup_ciphertext text, p_fixed_qr boolean
) returns jsonb language sql security invoker set search_path = ''
as $$
  select private.insert_issued_ticket(
    p_order_id, p_seq, p_event_id, p_tier_id, p_holder_name, p_public_token, p_public_key,
    p_private_ciphertext, p_key_id, p_backup_ciphertext, p_fixed_qr
  );
$$;

create or replace function public.list_issued_tickets(p_order_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.list_issued_tickets(p_order_id); $$;

create or replace function public.ticket_verify_material(p_token text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.ticket_verify_material(p_token); $$;

create or replace function public.enqueue_outbox(p_channel text, p_template text, p_payload jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.enqueue_outbox(p_channel, p_template, p_payload); $$;

create or replace function public.claim_email_outbox(p_limit int, p_owner text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.claim_email_outbox(p_limit, p_owner); $$;

create or replace function public.finish_email_outbox(p_id uuid, p_ok boolean, p_owner text)
returns void language sql security invoker set search_path = ''
as $$ select private.finish_email_outbox(p_id, p_ok, p_owner); $$;

create or replace function public.queue_day_of_nudges()
returns int language sql security invoker set search_path = ''
as $$ select private.queue_day_of_nudges(); $$;

create or replace function public.save_recovery_code(p_contact text, p_channel text, p_code_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.save_recovery_code(p_contact, p_channel, p_code_hash); $$;

create or replace function public.match_recovery_code(p_contact text, p_code_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.match_recovery_code(p_contact, p_code_hash); $$;

revoke all on function private.contact_has_tickets(text) from public, anon, authenticated;
revoke all on function private.pass_for_token(text) from public, anon, authenticated;
revoke all on function private.order_for_ticket_issue(text) from public, anon, authenticated;
revoke all on function private.insert_issued_ticket(uuid, int, uuid, uuid, text, text, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function private.list_issued_tickets(uuid) from public, anon, authenticated;
revoke all on function private.ticket_verify_material(text) from public, anon, authenticated;
revoke all on function private.enqueue_outbox(text, text, jsonb) from public, anon, authenticated;
revoke all on function private.claim_email_outbox(int, text) from public, anon, authenticated;
revoke all on function private.finish_email_outbox(uuid, boolean, text) from public, anon, authenticated;
revoke all on function private.queue_day_of_nudges() from public, anon, authenticated;
revoke all on function private.save_recovery_code(text, text, text) from public, anon, authenticated;
revoke all on function private.match_recovery_code(text, text) from public, anon, authenticated;

revoke all on function public.contact_has_tickets(text) from public, anon, authenticated;
revoke all on function public.pass_for_token(text) from public, anon, authenticated;
revoke all on function public.order_for_ticket_issue(text) from public, anon, authenticated;
revoke all on function public.insert_issued_ticket(uuid, int, uuid, uuid, text, text, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.list_issued_tickets(uuid) from public, anon, authenticated;
revoke all on function public.ticket_verify_material(text) from public, anon, authenticated;
revoke all on function public.enqueue_outbox(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.claim_email_outbox(int, text) from public, anon, authenticated;
revoke all on function public.finish_email_outbox(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.queue_day_of_nudges() from public, anon, authenticated;
revoke all on function public.save_recovery_code(text, text, text) from public, anon, authenticated;
revoke all on function public.match_recovery_code(text, text) from public, anon, authenticated;

grant execute on function private.contact_has_tickets(text) to service_role;
grant execute on function private.pass_for_token(text) to service_role;
grant execute on function private.order_for_ticket_issue(text) to service_role;
grant execute on function private.insert_issued_ticket(uuid, int, uuid, uuid, text, text, text, text, text, text, boolean) to service_role;
grant execute on function private.list_issued_tickets(uuid) to service_role;
grant execute on function private.ticket_verify_material(text) to service_role;
grant execute on function private.enqueue_outbox(text, text, jsonb) to service_role;
grant execute on function private.claim_email_outbox(int, text) to service_role;
grant execute on function private.finish_email_outbox(uuid, boolean, text) to service_role;
grant execute on function private.queue_day_of_nudges() to service_role;
grant execute on function private.save_recovery_code(text, text, text) to service_role;
grant execute on function private.match_recovery_code(text, text) to service_role;

grant execute on function public.contact_has_tickets(text) to service_role;
grant execute on function public.pass_for_token(text) to service_role;
grant execute on function public.order_for_ticket_issue(text) to service_role;
grant select, insert, update on public.tickets to service_role;
grant execute on function public.insert_issued_ticket(uuid, int, uuid, uuid, text, text, text, text, text, text, boolean) to service_role;
grant execute on function public.list_issued_tickets(uuid) to service_role;
grant execute on function public.ticket_verify_material(text) to service_role;
grant execute on function public.enqueue_outbox(text, text, jsonb) to service_role;
grant execute on function public.claim_email_outbox(int, text) to service_role;
grant execute on function public.finish_email_outbox(uuid, boolean, text) to service_role;
grant execute on function public.queue_day_of_nudges() to service_role;
grant execute on function public.save_recovery_code(text, text, text) to service_role;
grant execute on function public.match_recovery_code(text, text) to service_role;
