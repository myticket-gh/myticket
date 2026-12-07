-- 016a: a dedicated sender for refund-details link notices.
-- private.claim_refund_details_outbox is security definer because
-- refund_detail_links grants exclude service_role. The public wrapper stays invoker.
-- Generic email and WhatsApp claim/finish functions are not replaced.

create or replace function private.claim_refund_details_outbox(p_channel text, p_limit int, p_owner text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_limit int := least(greatest(coalesce(p_limit, 5), 0), 5);
  v_prefix text;
  v_row record;
  v_rest text;
  v_to text;
  v_reason text;
  v_live boolean;
  v_leased jsonb := '[]'::jsonb;
begin
  if p_owner is null or pg_catalog.length(p_owner) < 8 then
    return '[]'::jsonb;
  end if;
  if p_channel is distinct from 'email' and p_channel is distinct from 'whatsapp' then
    return '[]'::jsonb;
  end if;
  v_prefix := case p_channel
    when 'email' then 'refund-details-link:'
    when 'whatsapp' then 'refund-details-whatsapp:'
    else ''
  end;

  for v_row in
    select id, dedupe_key, payload, template_id
    from public.outbox_messages
    where channel = p_channel
      and status = 'pending'
      and (next_try_at is null or next_try_at <= pg_catalog.now())
      and coalesce(template_id, '') like 'refund_details%'
    order by created_at
    limit v_limit
    for update skip locked
  loop
    v_reason := null;
    v_to := pg_catalog.btrim(coalesce(v_row.payload ->> 'to', ''));
    v_rest := case
      when v_row.dedupe_key is not null and pg_catalog.starts_with(v_row.dedupe_key, v_prefix)
        then pg_catalog.substr(v_row.dedupe_key, pg_catalog.length(v_prefix) + 1)
      else null
    end;
    if v_rest is null or v_rest !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_reason := 'malformed_payload';
    elsif v_to = '' then
      v_reason := 'malformed_payload';
    else
      select
        l.consumed_at is null
        and l.revoked_at is null
        and l.expires_at > pg_catalog.now()
        and l.attempts < 5
      into v_live
      from public.refund_detail_links l
      where l.id = v_rest::uuid;
      if v_live is distinct from true then
        v_reason := 'link_not_live';
      end if;
    end if;

    if v_reason is not null then
      update public.outbox_messages
      set status = 'dead',
          lease_owner = null,
          lease_expires_at = null,
          next_try_at = null,
          last_error = v_reason,
          payload = pg_catalog.jsonb_build_object('text', 'link removed')
      where id = v_row.id;
    else
      update public.outbox_messages
      set status = 'leased',
          lease_owner = p_owner,
          lease_expires_at = pg_catalog.now() + interval '60 seconds'
      where id = v_row.id;
      v_leased := v_leased || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'id', v_row.id,
        'payload', v_row.payload,
        'template_id', v_row.template_id
      ));
    end if;
  end loop;

  return v_leased;
end;
$fn$;

create or replace function public.claim_refund_details_outbox(p_channel text, p_limit int, p_owner text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.claim_refund_details_outbox(p_channel, p_limit, p_owner);
$$;

create or replace function private.finish_refund_details_outbox(
  p_id uuid,
  p_ok boolean,
  p_owner text,
  p_error text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_error text;
  v_code text;
  v_permanent boolean;
  v_scrub jsonb := pg_catalog.jsonb_build_object('text', 'link removed');
begin
  if p_ok then
    update public.outbox_messages
       set status = 'sent',
           lease_owner = null,
           lease_expires_at = null,
           payload = v_scrub
     where id = p_id and lease_owner = p_owner and status = 'leased';
    return;
  end if;

  v_error := pg_catalog.left(coalesce(p_error, ''), 200);
  v_code := (pg_catalog.regexp_match(v_error, '^[0-9]{3}'))[1];
  if v_error like '%@%' or v_error ~ '[0-9]{8,}' then
    v_error := case when v_code is not null then v_code || ' redacted_error' else 'redacted_error' end;
  end if;
  if p_error = 'malformed_payload' then
    v_error := 'malformed_payload';
  end if;
  if p_error = 'link_not_live' then
    v_error := 'link_not_live';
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
           else pg_catalog.now() + pg_catalog.make_interval(mins => pg_catalog.power(2, tries + 1)::int)
         end,
         payload = case
           when tries + 1 >= 5 or v_permanent then v_scrub
           else payload
         end
   where id = p_id and lease_owner = p_owner and status = 'leased';
end;
$fn$;

create or replace function public.finish_refund_details_outbox(
  p_id uuid,
  p_ok boolean,
  p_owner text,
  p_error text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.finish_refund_details_outbox(p_id, p_ok, p_owner, p_error);
$$;

revoke all on function private.claim_refund_details_outbox(text, int, text) from public, anon, authenticated;
revoke all on function public.claim_refund_details_outbox(text, int, text) from public, anon, authenticated;
revoke all on function private.finish_refund_details_outbox(uuid, boolean, text, text) from public, anon, authenticated;
revoke all on function public.finish_refund_details_outbox(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function private.claim_refund_details_outbox(text, int, text) to service_role;
grant execute on function public.claim_refund_details_outbox(text, int, text) to service_role;
grant execute on function private.finish_refund_details_outbox(uuid, boolean, text, text) to service_role;
grant execute on function public.finish_refund_details_outbox(uuid, boolean, text, text) to service_role;

-- A capped day says the check failed. It does not repeat an older balance.
create or replace function public.admin_paystack_balance_view()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_latest public.paystack_balance_checks%rowtype;
  v_good public.paystack_balance_checks%rowtype;
  v_stale boolean;
  v_state text;
  v_day date;
  v_capped boolean;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;

  select * into v_latest
  from public.paystack_balance_checks
  order by checked_at desc, ok desc
  limit 1;
  select * into v_good
  from public.paystack_balance_checks
  where ok
  order by checked_at desc
  limit 1;

  -- The latest check wins. A failed check is unknown, never low and never fine.
  -- Three misses, spaced at least ten minutes apart, cap the day.
  -- A capped day is failed even when the newest check is an older success,
  -- so the banner does not say the balance is fine with no finish today.
  -- Stale means the last good check is missing or older than 26 hours.
  v_day := (pg_catalog.now() at time zone 'Africa/Accra')::date;
  v_capped := coalesce((select c.capped from public.paystack_balance_claims c where c.accra_day = v_day), false);
  v_stale := v_good.id is null or v_good.checked_at < pg_catalog.now() - interval '26 hours';

  if v_capped then
    v_state := 'failed';
  elsif v_latest.id is null then
    v_state := 'none';
  elsif not v_latest.ok then
    v_state := 'unknown';
  elsif v_latest.checked_at < pg_catalog.now() - interval '26 hours' then
    v_state := 'stale';
  elsif v_latest.low then
    v_state := 'low';
  else
    v_state := 'ok';
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'state', v_state,
    'stale', v_stale,
    'balance_pesewas', case when v_state = 'failed' then null when v_latest.ok then v_latest.balance_pesewas else null end,
    'held_pesewas', case when v_state = 'failed' then null else v_latest.held_pesewas end,
    'open_refund_pesewas', case when v_state = 'failed' then null else v_latest.open_refund_pesewas end,
    'low', case when v_state = 'failed' then null when v_latest.ok then v_latest.low else false end
  );
end;
$fn$;

revoke all on function public.admin_paystack_balance_view() from public, anon, authenticated, service_role;
grant execute on function public.admin_paystack_balance_view() to authenticated;
