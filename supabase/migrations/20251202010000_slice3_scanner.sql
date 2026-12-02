-- Slice 3 scanner. New objects only. Gate secrets stay off gate_links.
-- The pack reads tickets, orders, events, and tiers. It does not read ticket_secrets.

alter table public.tickets
  add column if not exists backup_code_hash text,
  add column if not exists voided_at timestamptz;

alter table public.gate_links
  add column if not exists label text,
  add column if not exists expires_at timestamptz,
  add column if not exists revoked_at timestamptz,
  add column if not exists unlock_generation int not null default 0;

create index if not exists gate_links_event_idx on public.gate_links (event_id);

alter table public.ticket_scans
  add column if not exists gate_link_id uuid references public.gate_links (id),
  add column if not exists client_scan_id text,
  add column if not exists method text,
  add column if not exists verdict text,
  add column if not exists reason text,
  add column if not exists admitted boolean not null default false,
  add column if not exists counts_as_qr boolean not null default false,
  add column if not exists conflict boolean not null default false,
  add column if not exists scanned_at timestamptz,
  add column if not exists device_label text;

create unique index if not exists ticket_scans_client_uidx
  on public.ticket_scans (gate_link_id, client_scan_id);
create unique index if not exists ticket_scans_one_admission
  on public.ticket_scans (ticket_id) where admitted;
create index if not exists ticket_scans_ticket_idx on public.ticket_scans (ticket_id);

create table public.gate_link_secrets (
  gate_link_id uuid primary key references public.gate_links (id) on delete cascade,
  token_hash text not null,
  code_hash text,
  code_expires_at timestamptz,
  session_hash text,
  device_hash text,
  wrong_count int not null default 0,
  locked_until timestamptz
);

create unique index gate_link_secrets_token_uidx on public.gate_link_secrets (token_hash);
create unique index gate_link_secrets_session_uidx on public.gate_link_secrets (session_hash) where session_hash is not null;

alter table public.gate_link_secrets enable row level security;
alter table public.gate_link_secrets force row level security;
revoke all on public.gate_link_secrets from public, anon, authenticated;
grant select, insert, update on public.gate_link_secrets to service_role;

create policy gate_link_secrets_deny_anon on public.gate_link_secrets
  for all to anon using (false) with check (false);
create policy gate_link_secrets_deny_auth on public.gate_link_secrets
  for all to authenticated using (false) with check (false);

comment on table public.gate_link_secrets is
  'Hashes for a staff link, its one-time code, the device, and the session. service_role only.';

create or replace function private.event_owner(p_actor uuid, p_event_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.events as event
    join public.organizer_members as member on member.organizer_id = event.organizer_id
    where event.id = p_event_id
      and member.profile_id = p_actor
      and member.role = 'owner'
  );
$$;

create or replace function private.set_ticket_backup_hash(p_token text, p_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_token is null or p_hash is null or length(p_hash) < 16 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  update public.tickets
     set backup_code_hash = p_hash
   where public_token = p_token;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

create or replace function private.create_gate_link(
  p_actor uuid,
  p_event_id uuid,
  p_label text,
  p_token_hash text,
  p_code_hash text,
  p_code_expires_at timestamptz,
  p_expires_at timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.event_owner(p_actor, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_token_hash is null or length(p_token_hash) < 16 or p_code_hash is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.gate_links (event_id, label, expires_at)
  values (p_event_id, pg_catalog.left(coalesce(p_label, 'Door'), 80), p_expires_at)
  returning id into v_id;
  insert into public.gate_link_secrets (gate_link_id, token_hash, code_hash, code_expires_at)
  values (v_id, p_token_hash, p_code_hash, p_code_expires_at);
  perform private.audit_log_insert_svc(p_actor, 'user', 'gate_link_create', v_id::text, pg_catalog.jsonb_build_object('event_id', p_event_id));
  return pg_catalog.jsonb_build_object('ok', true, 'link_id', v_id);
end;
$$;

create or replace function private.redeem_gate_link(
  p_token_hash text,
  p_code_hash text,
  p_device_hash text,
  p_session_hash text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_secret public.gate_link_secrets%rowtype;
  v_link public.gate_links%rowtype;
begin
  if p_token_hash is null or p_code_hash is null or p_device_hash is null or p_session_hash is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  select * into v_secret from public.gate_link_secrets where token_hash = p_token_hash for update;
  if v_secret.gate_link_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  select * into v_link from public.gate_links where id = v_secret.gate_link_id for update;
  if v_link.revoked_at is not null or (v_link.expires_at is not null and v_link.expires_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'revoked');
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'locked');
  end if;
  if v_secret.code_hash is distinct from p_code_hash
     or v_secret.code_expires_at is null
     or v_secret.code_expires_at <= pg_catalog.now() then
    update public.gate_link_secrets
       set wrong_count = wrong_count + 1,
           locked_until = case when wrong_count + 1 >= 5 then pg_catalog.now() + interval '5 minutes' else locked_until end
     where gate_link_id = v_secret.gate_link_id;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if v_secret.device_hash is not null and v_secret.device_hash is distinct from p_device_hash then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_device');
  end if;
  update public.gate_link_secrets
     set device_hash = p_device_hash,
         session_hash = p_session_hash,
         code_hash = null,
         wrong_count = 0
   where gate_link_id = v_secret.gate_link_id;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'link_id', v_link.id,
    'event_id', v_link.event_id,
    'unlock_generation', v_link.unlock_generation,
    'ends_at', (select ends_at from public.events where id = v_link.event_id)
  );
end;
$$;

create or replace function private.gate_pack(p_session_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_link public.gate_links%rowtype;
  v_ends timestamptz;
  v_tickets jsonb;
begin
  select link.* into v_link
  from public.gate_link_secrets as secret
  join public.gate_links as link on link.id = secret.gate_link_id
  where secret.session_hash = p_session_hash;
  if v_link.id is null or v_link.revoked_at is not null or (v_link.expires_at is not null and v_link.expires_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  select ends_at into v_ends from public.events where id = v_link.event_id;
  if v_ends is not null and v_ends + interval '24 hours' <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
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
    and ticket.public_token is not null;
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'eventId', v_link.event_id,
    'endsAt', v_ends,
    'unlockGeneration', v_link.unlock_generation,
    'tickets', v_tickets
  );
end;
$$;

create or replace function private.sync_gate_scans(p_session_hash text, p_body jsonb)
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
  v_scan jsonb;
  v_count int;
  v_token text;
  v_ticket uuid;
  v_winner uuid;
  v_client text;
  v_method text;
  v_verdict text;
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
  v_count := pg_catalog.jsonb_array_length(coalesce(p_body -> 'scans', '[]'::jsonb));
  if v_count > 100 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many');
  end if;

  for v_scan in select value from pg_catalog.jsonb_array_elements(coalesce(p_body -> 'scans', '[]'::jsonb))
  loop
    v_client := v_scan ->> 'clientScanId';
    v_token := v_scan ->> 'token';
    v_method := v_scan ->> 'method';
    v_verdict := v_scan ->> 'verdict';
    if v_client is null or length(v_client) < 4 or length(v_client) > 80 then
      continue;
    end if;
    if v_method not in ('qr', 'backup', 'name') then
      v_method := 'name';
    end if;
    if v_verdict is distinct from 'valid' then
      v_verdict := 'invalid';
    end if;
    select id into v_ticket from public.tickets
     where public_token = v_token and event_id = v_event;
    if v_ticket is null then
      v_verdict := 'invalid';
    end if;
    insert into public.ticket_scans (
      ticket_id, gate_link_id, client_scan_id, method, verdict, reason,
      admitted, counts_as_qr, conflict, scanned_at, device_label
    ) values (
      v_ticket, v_link, v_client, v_method, v_verdict, pg_catalog.left(coalesce(v_scan ->> 'reason', ''), 80),
      false, false, false, nullif(v_scan ->> 'scannedAt', '')::timestamptz, pg_catalog.left(coalesce(v_scan ->> 'deviceLabel', ''), 40)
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
    order by scanned_at asc nulls last, client_scan_id asc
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

create or replace function private.revoke_gate_link(p_actor uuid, p_link_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event uuid;
begin
  select event_id into v_event from public.gate_links where id = p_link_id;
  if v_event is null or not private.event_owner(p_actor, v_event) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update public.gate_links set revoked_at = pg_catalog.now() where id = p_link_id and revoked_at is null;
  perform private.audit_log_insert_svc(p_actor, 'user', 'gate_link_revoke', p_link_id::text, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

create or replace function private.unlock_gate_link(p_actor uuid, p_link_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event uuid;
begin
  select event_id into v_event from public.gate_links where id = p_link_id;
  if v_event is null or not private.event_owner(p_actor, v_event) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update public.gate_links set unlock_generation = unlock_generation + 1 where id = p_link_id;
  update public.gate_link_secrets set wrong_count = 0, locked_until = null where gate_link_id = p_link_id;
  perform private.audit_log_insert_svc(p_actor, 'user', 'gate_unlock', p_link_id::text, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

create or replace function private.gate_counts(p_actor uuid, p_event_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
  v_links jsonb;
begin
  if not private.event_owner(p_actor, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select count(*) into v_count
  from public.ticket_scans as scan
  join public.tickets as ticket on ticket.id = scan.ticket_id
  where ticket.event_id = p_event_id and scan.admitted;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', link.id,
    'label', link.label,
    'revoked', link.revoked_at is not null,
    'expires_at', link.expires_at,
    'unlock_generation', link.unlock_generation
  )), '[]'::jsonb)
    into v_links
  from public.gate_links as link
  where link.event_id = p_event_id;
  return pg_catalog.jsonb_build_object('ok', true, 'checked_in', v_count, 'links', v_links);
end;
$$;

create or replace function public.set_ticket_backup_hash(p_token text, p_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.set_ticket_backup_hash(p_token, p_hash); $$;

create or replace function public.create_gate_link(
  p_actor uuid, p_event_id uuid, p_label text, p_token_hash text, p_code_hash text,
  p_code_expires_at timestamptz, p_expires_at timestamptz
) returns jsonb language sql security invoker set search_path = ''
as $$ select private.create_gate_link(p_actor, p_event_id, p_label, p_token_hash, p_code_hash, p_code_expires_at, p_expires_at); $$;

create or replace function public.redeem_gate_link(p_token_hash text, p_code_hash text, p_device_hash text, p_session_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.redeem_gate_link(p_token_hash, p_code_hash, p_device_hash, p_session_hash); $$;

create or replace function public.gate_pack(p_session_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.gate_pack(p_session_hash); $$;

create or replace function public.sync_gate_scans(p_session_hash text, p_body jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.sync_gate_scans(p_session_hash, p_body); $$;

create or replace function public.revoke_gate_link(p_actor uuid, p_link_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.revoke_gate_link(p_actor, p_link_id); $$;

create or replace function public.unlock_gate_link(p_actor uuid, p_link_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.unlock_gate_link(p_actor, p_link_id); $$;

create or replace function public.gate_counts(p_actor uuid, p_event_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.gate_counts(p_actor, p_event_id); $$;

revoke all on function private.event_owner(uuid, uuid) from public, anon, authenticated;
revoke all on function private.set_ticket_backup_hash(text, text) from public, anon, authenticated;
revoke all on function private.create_gate_link(uuid, uuid, text, text, text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.redeem_gate_link(text, text, text, text) from public, anon, authenticated;
revoke all on function private.gate_pack(text) from public, anon, authenticated;
revoke all on function private.sync_gate_scans(text, jsonb) from public, anon, authenticated;
revoke all on function private.revoke_gate_link(uuid, uuid) from public, anon, authenticated;
revoke all on function private.unlock_gate_link(uuid, uuid) from public, anon, authenticated;
revoke all on function private.gate_counts(uuid, uuid) from public, anon, authenticated;

revoke all on function public.set_ticket_backup_hash(text, text) from public, anon, authenticated;
revoke all on function public.create_gate_link(uuid, uuid, text, text, text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.redeem_gate_link(text, text, text, text) from public, anon, authenticated;
revoke all on function public.gate_pack(text) from public, anon, authenticated;
revoke all on function public.sync_gate_scans(text, jsonb) from public, anon, authenticated;
revoke all on function public.revoke_gate_link(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unlock_gate_link(uuid, uuid) from public, anon, authenticated;
revoke all on function public.gate_counts(uuid, uuid) from public, anon, authenticated;

grant execute on function private.event_owner(uuid, uuid) to service_role;
grant execute on function private.set_ticket_backup_hash(text, text) to service_role;
grant execute on function private.create_gate_link(uuid, uuid, text, text, text, timestamptz, timestamptz) to service_role;
grant execute on function private.redeem_gate_link(text, text, text, text) to service_role;
grant execute on function private.gate_pack(text) to service_role;
grant execute on function private.sync_gate_scans(text, jsonb) to service_role;
grant execute on function private.revoke_gate_link(uuid, uuid) to service_role;
grant execute on function private.unlock_gate_link(uuid, uuid) to service_role;
grant execute on function private.gate_counts(uuid, uuid) to service_role;

grant execute on function public.set_ticket_backup_hash(text, text) to service_role;
grant execute on function public.create_gate_link(uuid, uuid, text, text, text, timestamptz, timestamptz) to service_role;
grant execute on function public.redeem_gate_link(text, text, text, text) to service_role;
grant execute on function public.gate_pack(text) to service_role;
grant execute on function public.sync_gate_scans(text, jsonb) to service_role;
grant execute on function public.revoke_gate_link(uuid, uuid) to service_role;
grant execute on function public.unlock_gate_link(uuid, uuid) to service_role;
grant execute on function public.gate_counts(uuid, uuid) to service_role;
