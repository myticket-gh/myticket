-- Bind every sync to the device that redeemed the link.
-- The proof key may be passed by the server as an argument. It is never read from the phone.
-- Two-argument calls still use the transaction setting, which is how the database tests sign decisions.

drop function if exists public.sync_gate_scans(text, jsonb);
drop function if exists private.sync_gate_scans(text, jsonb);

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
  v_scan jsonb;
  v_count int;
  v_token text;
  v_ticket uuid;
  v_winner uuid;
  v_client text;
  v_method text;
  v_verdict text;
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
  select secret.device_hash into v_bound
  from public.gate_link_secrets as secret
  where secret.gate_link_id = v_link;
  if v_bound is null or v_bound is distinct from coalesce(p_body ->> 'deviceHash', '') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_device');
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
      and v_scanned >= pg_catalog.now() - interval '2 minutes'
      and v_scanned <= pg_catalog.now() + interval '2 minutes';
    v_sig := case when coalesce(v_scan ->> 'signatureOk', '') = 'true' then 'true' else 'false' end;
    v_counts_text := case when coalesce(v_scan ->> 'countsAsQr', '') = 'true' then 'true' else 'false' end;
    v_canonical := v_client || '|' || coalesce(v_token, '') || '|' || v_method || '|' || v_sig || '|' || coalesce(v_scan ->> 'scannedAt', '') || '|' || v_counts_text;
    v_proof_ok := v_key is not null and v_key <> '' and coalesce(v_scan ->> 'proof', '') <> ''
      and v_scan ->> 'proof' = pg_catalog.encode(public.hmac(pg_catalog.convert_to(v_canonical, 'UTF8'), pg_catalog.convert_to(v_key, 'UTF8'), 'sha256'), 'hex');
    v_counts := false;
    v_verdict := 'invalid';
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
      v_ticket, v_link, v_client, v_method, v_verdict, pg_catalog.left(coalesce(v_scan ->> 'reason', ''), 80),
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

drop function if exists public.sync_gate_scans(text, jsonb, text);
create or replace function public.sync_gate_scans(p_session_hash text, p_body jsonb, p_proof_key text default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.sync_gate_scans(p_session_hash, p_body, p_proof_key); $$;

revoke all on function private.sync_gate_scans(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.sync_gate_scans(text, jsonb, text) from public, anon, authenticated;
grant execute on function private.sync_gate_scans(text, jsonb, text) to service_role;
grant execute on function public.sync_gate_scans(text, jsonb, text) to service_role;

drop function if exists public.gate_pack(text);
drop function if exists private.gate_pack(text);

create or replace function private.gate_pack(p_session_hash text, p_device_hash text)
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
  where secret.session_hash = p_session_hash
    and secret.device_hash = p_device_hash
    and p_device_hash is not null
    and p_device_hash <> '';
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

create or replace function public.gate_pack(p_session_hash text, p_device_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.gate_pack(p_session_hash, p_device_hash); $$;

create or replace function public.gate_pack(p_session_hash text)
returns jsonb language sql security invoker set search_path = ''
as $$ select public.gate_pack(p_session_hash, ''); $$;

revoke all on function private.gate_pack(text, text) from public, anon, authenticated;
revoke all on function public.gate_pack(text, text) from public, anon, authenticated;
revoke all on function public.gate_pack(text) from public, anon, authenticated;
grant execute on function private.gate_pack(text, text) to service_role;
grant execute on function public.gate_pack(text, text) to service_role;
grant execute on function public.gate_pack(text) to service_role;
