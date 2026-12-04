-- Failed email sends back off, keep a short error, and stop. WhatsApp stays parked.

alter table public.outbox_messages
  add column if not exists last_error text;

drop function if exists public.finish_email_outbox(uuid, boolean, text);
drop function if exists private.finish_email_outbox(uuid, boolean, text);
drop function if exists public.finish_email_outbox(uuid, boolean, text, text);
drop function if exists private.finish_email_outbox(uuid, boolean, text, text);

create function private.finish_email_outbox(p_id uuid, p_ok boolean, p_owner text, p_error text default null)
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

create function public.finish_email_outbox(p_id uuid, p_ok boolean, p_owner text, p_error text default null)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.finish_email_outbox(p_id, p_ok, p_owner, p_error);
$$;

revoke all on function private.finish_email_outbox(uuid, boolean, text, text) from public, anon, authenticated;
revoke all on function public.finish_email_outbox(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function private.finish_email_outbox(uuid, boolean, text, text) to service_role;
grant execute on function public.finish_email_outbox(uuid, boolean, text, text) to service_role;
