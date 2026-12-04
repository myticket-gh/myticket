-- A refund Paystack failed is terminal. "failed" stays our own POST failure, retried with backoff.

create unique index if not exists outbox_refund_failed_organiser_once
  on public.outbox_messages (channel, template_id, (payload->>'refund_id'))
  where template_id = 'refund_failed_organiser' and payload ? 'refund_id';

create or replace function public.apply_refund_event(
  p_reference text,
  p_provider_refund_id text,
  p_provider_status text,
  p_amount int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refunds%rowtype;
  v_next text;
  v_owner_email text;
  v_event uuid;
  v_terminal boolean;
begin
  select * into v_refund from public.refunds
  where refund_reference = p_reference
     or id::text = replace(coalesce(p_reference, ''), 'rf-', '')
  order by created_at desc
  limit 1
  for update;
  if v_refund.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
  end if;
  if p_amount is not null and p_amount is distinct from v_refund.amount_pesewas then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.amount_mismatch', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'amount', p_amount)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'amount_mismatch');
  end if;
  if v_refund.status = 'succeeded' and p_provider_status is distinct from 'processed' then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'status', v_refund.status);
  end if;
  -- Already terminal. A second notice does not audit or email again. processed still wins.
  if v_refund.status = 'needs_attention' and p_provider_status is distinct from 'processed' then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'status', v_refund.status);
  end if;
  v_next := case p_provider_status
    when 'processed' then 'succeeded'
    when 'failed' then 'needs_attention'
    when 'needs-attention' then 'needs_attention'
    when 'pending' then 'sent'
    when 'processing' then 'sent'
    else null
  end;
  if v_next is null then
    return pg_catalog.jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if v_refund.status = v_next and v_refund.provider_status is not distinct from p_provider_status then
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'status', v_refund.status);
  end if;

  v_terminal := p_provider_status in ('failed', 'needs-attention');
  update public.refunds
  set status = v_next,
      provider_status = p_provider_status,
      provider_refund_id = coalesce(nullif(p_provider_refund_id, ''), provider_refund_id),
      last_error = case when v_terminal then 'provider_refund_failed' else last_error end,
      next_try_at = case when v_terminal then null else next_try_at end,
      updated_at = pg_catalog.now()
  where id = v_refund.id;

  perform private.audit_log_insert_svc(
    null, 'system', 'refund.' || v_next, 'refund',
    pg_catalog.jsonb_build_object(
      'id', v_refund.id,
      'status', v_next,
      'provider_status', p_provider_status
    )
  );

  if v_terminal and v_refund.status is distinct from 'needs_attention' then
    select o.event_id, u.email
      into v_event, v_owner_email
    from public.orders o
    join public.organizers g on g.id = o.organizer_id
    join public.profiles p on p.id = g.owner_profile_id
    join auth.users u on u.id = p.user_id
    where o.id = v_refund.order_id;

    begin
      insert into public.outbox_messages (channel, template_id, payload)
      values (
        'email',
        'refund_failed_organiser',
        pg_catalog.jsonb_build_object(
          'to', coalesce(v_owner_email, ''),
          'subject', 'A refund needs attention',
          'text',
            'Paystack could not pay a refund. The ticket price is still owed to the buyer. '
            || 'Booking and payment fees are not refunded. '
            || 'Check Paystack refunds to retry or check in admin.',
          'refund_id', v_refund.id,
          'event_id', v_event
        )
      );
    exception
      when unique_violation then
        null;
    end;
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'status', v_next);
end;
$$;

create or replace function private.note_refund_result(p_reference text, p_amount int, p_ok boolean, p_error text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_tries int;
begin
  if p_reference like 'rf-%' then
    select * into v_refund from public.refunds where refund_reference = p_reference limit 1;
    if v_refund.id is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  else
    select * into v_payment from public.payments where reference = p_reference limit 1;
    if v_payment.id is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if (select count(*) from public.refunds where payment_id = v_payment.id) > 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'ambiguous_refund');
    end if;
    select * into v_refund from public.refunds where payment_id = v_payment.id order by created_at desc limit 1;
  end if;
  if v_refund.id is null then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.missing', 'refund',
      pg_catalog.jsonb_build_object('reference', p_reference)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
  end if;
  -- Terminal for the worker, and still open for the clean-event rule.
  if v_refund.status in ('succeeded', 'needs_attention')
     or v_refund.provider_status in ('failed', 'needs-attention') then
    return pg_catalog.jsonb_build_object('ok', true, 'status', v_refund.status, 'ignored', true);
  end if;
  if p_error = 'unknown_provider_status' then
    update public.refunds
    set last_error = 'unknown_provider_status', updated_at = pg_catalog.now()
    where id = v_refund.id;
    return pg_catalog.jsonb_build_object('ok', true, 'status', v_refund.status);
  end if;
  if p_error = 'missing_refund_reference' then
    update public.refunds
    set status = 'needs_attention',
        last_error = 'missing_refund_reference',
        next_try_at = null,
        updated_at = pg_catalog.now()
    where id = v_refund.id;
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.needs_attention', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'needs_attention', 'last_error', 'missing_refund_reference')
    );
    return pg_catalog.jsonb_build_object('ok', true, 'status', 'needs_attention');
  end if;
  if p_ok then
    update public.refunds
    set status = 'sent', next_try_at = null, updated_at = pg_catalog.now(), tries = greatest(tries, 1)
    where id = v_refund.id;
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.sent', 'refund',
      pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'sent')
    );
    return pg_catalog.jsonb_build_object('ok', true, 'status', 'sent');
  end if;
  v_tries := coalesce(v_refund.tries, 0) + 1;
  update public.refunds
  set status = 'failed',
      tries = v_tries,
      next_try_at = pg_catalog.now() + make_interval(mins => least(60, power(2, v_tries))::int),
      updated_at = pg_catalog.now()
  where id = v_refund.id;
  perform private.audit_log_insert_svc(
    null, 'system', 'refund.failed', 'refund',
    pg_catalog.jsonb_build_object('id', v_refund.id, 'status', 'failed', 'tries', v_tries)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'status', 'failed', 'tries', v_tries);
end;
$$;

drop function if exists public.list_due_refunds();
drop function if exists private.list_due_refunds();

create function private.list_due_refunds()
returns table (
  reference text,
  amount_pesewas int,
  tries int,
  refund_reference text,
  provider_status text,
  provider_refund_id text
)
language sql
security definer
set search_path = ''
as $$
  select p.reference, r.amount_pesewas, r.tries, r.refund_reference, r.provider_status, r.provider_refund_id
  from public.refunds r
  join public.payments p on p.id = r.payment_id
  where p.reference is not null
    and r.provider_status is distinct from 'failed'
    and r.provider_status is distinct from 'needs-attention'
    and (
      (r.status = 'recorded' and r.created_at <= pg_catalog.now() - interval '2 minutes')
      or (r.status = 'failed' and r.next_try_at is not null and r.next_try_at <= pg_catalog.now())
    )
  order by r.created_at
  limit 20;
$$;

create function public.list_due_refunds()
returns table (
  reference text,
  amount_pesewas int,
  tries int,
  refund_reference text,
  provider_status text,
  provider_refund_id text
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.list_due_refunds();
$$;

revoke all on function private.list_due_refunds() from public, anon, authenticated;
revoke all on function public.list_due_refunds() from public, anon, authenticated;
grant execute on function private.list_due_refunds() to service_role;
grant execute on function public.list_due_refunds() to service_role;

drop function if exists public.list_failed_refunds();
drop function if exists private.list_failed_refunds();

create function private.list_failed_refunds()
returns table (reference text, amount_pesewas int, tries int, status text)
language sql
security definer
set search_path = ''
as $$
  select p.reference, r.amount_pesewas, r.tries, r.status
  from public.refunds r
  join public.payments p on p.id = r.payment_id
  where p.reference is not null
    and (
      r.status = 'failed'
      or (r.status = 'needs_attention' and r.provider_status in ('failed', 'needs-attention'))
    )
  order by r.created_at desc
  limit 20;
$$;

create function public.list_failed_refunds()
returns table (reference text, amount_pesewas int, tries int, status text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if session_user::text not in ('postgres', 'service_role')
     and coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '') <> 'service_role'
     and not private.is_platform_admin() then
    return;
  end if;
  return query select * from private.list_failed_refunds();
end;
$$;

revoke all on function private.list_failed_refunds() from public, anon, authenticated;
revoke all on function public.list_failed_refunds() from public, anon;
grant execute on function private.list_failed_refunds() to service_role;
grant execute on function public.list_failed_refunds() to authenticated, service_role;
