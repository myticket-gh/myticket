-- Failed WhatsApp sends back off the same way email does.
-- Claim still skips event_cancelled templates.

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
       and (next_try_at is null or next_try_at <= pg_catalog.now())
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

drop function if exists public.finish_whatsapp_outbox(uuid, boolean, text);
drop function if exists private.finish_whatsapp_outbox(uuid, boolean, text);
drop function if exists public.finish_whatsapp_outbox(uuid, boolean, text, text);
drop function if exists private.finish_whatsapp_outbox(uuid, boolean, text, text);

create function private.finish_whatsapp_outbox(p_id uuid, p_ok boolean, p_owner text, p_error text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_error text;
  v_code text;
  v_permanent boolean;
begin
  if p_ok then
    update public.outbox_messages
       set status = 'sent', lease_owner = null, lease_expires_at = null
     where id = p_id and lease_owner = p_owner and status = 'leased';
    return;
  end if;

  v_error := left(coalesce(p_error, ''), 200);
  v_code := substring(v_error from '^[0-9]{3}');
  if v_error like '%@%' then
    v_error := case when v_code is not null then v_code || ' redacted_error' else 'redacted_error' end;
  end if;
  if p_error = 'malformed_payload' then
    v_error := 'malformed_payload';
  end if;
  v_permanent := p_error = 'malformed_payload'
    or (
      v_code is not null
      and v_code::int >= 400
      and v_code::int < 500
      and v_code not in ('408', '429')
    );

  update public.outbox_messages
     set tries = tries + 1,
         lease_owner = null,
         lease_expires_at = null,
         last_error = nullif(v_error, ''),
         status = case
           when tries + 1 >= 5 or v_permanent then 'dead'::public.outbox_status
           else 'pending'::public.outbox_status
         end,
         next_try_at = case
           when tries + 1 >= 5 or v_permanent then null
           else pg_catalog.now() + make_interval(mins => power(2, tries + 1)::int)
         end
   where id = p_id and lease_owner = p_owner and status = 'leased';
end;
$$;

create function public.finish_whatsapp_outbox(p_id uuid, p_ok boolean, p_owner text, p_error text default null)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.finish_whatsapp_outbox(p_id, p_ok, p_owner, p_error);
$$;

revoke all on function private.finish_whatsapp_outbox(uuid, boolean, text, text) from public, anon, authenticated;
revoke all on function public.finish_whatsapp_outbox(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function private.finish_whatsapp_outbox(uuid, boolean, text, text) to service_role;
grant execute on function public.finish_whatsapp_outbox(uuid, boolean, text, text) to service_role;
