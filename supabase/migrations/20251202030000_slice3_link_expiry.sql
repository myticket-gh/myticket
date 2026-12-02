-- A staff link cannot outlive the event by more than 24 hours.
-- A null expiry, or one later than that cap, is ignored.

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
  v_ends timestamptz;
  v_cap timestamptz;
  v_expires timestamptz;
begin
  if not private.event_owner(p_actor, p_event_id) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_token_hash is null or length(p_token_hash) < 16 or p_code_hash is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select ends_at into v_ends from public.events where id = p_event_id;
  if v_ends is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  v_cap := v_ends + interval '24 hours';
  if p_expires_at is not null and p_expires_at < v_cap then
    v_expires := p_expires_at;
  else
    v_expires := v_cap;
  end if;
  insert into public.gate_links (event_id, label, expires_at)
  values (p_event_id, pg_catalog.left(coalesce(p_label, 'Door'), 80), v_expires)
  returning id into v_id;
  insert into public.gate_link_secrets (gate_link_id, token_hash, code_hash, code_expires_at)
  values (v_id, p_token_hash, p_code_hash, p_code_expires_at);
  perform private.audit_log_insert_svc(p_actor, 'user', 'gate_link_create', v_id::text, pg_catalog.jsonb_build_object('event_id', p_event_id));
  return pg_catalog.jsonb_build_object('ok', true, 'link_id', v_id, 'expires_at', v_expires);
end;
$$;
