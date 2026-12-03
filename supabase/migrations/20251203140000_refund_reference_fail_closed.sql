-- A missing rf- reference is needs_attention, not a new Paystack refund.
-- New migration only. Reviewed migrations are unchanged.

drop function if exists public.note_refund_result(text, int, boolean);
drop function if exists private.note_refund_result(text, int, boolean);

create function private.note_refund_result(p_reference text, p_amount int, p_ok boolean, p_error text default null)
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
  select * into v_payment from public.payments where reference = p_reference limit 1;
  if v_payment.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_refund from public.refunds where payment_id = v_payment.id order by created_at desc limit 1;
  if v_refund.id is null then
    perform private.audit_log_insert_svc(
      null, 'system', 'refund.missing', 'refund',
      pg_catalog.jsonb_build_object('reference', p_reference)
    );
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'no_refund_row');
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

create function public.note_refund_result(p_reference text, p_amount int, p_ok boolean, p_error text default null)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.note_refund_result(p_reference, p_amount, p_ok, p_error);
$$;

revoke all on function private.note_refund_result(text, int, boolean, text) from public, anon, authenticated;
revoke all on function public.note_refund_result(text, int, boolean, text) from public, anon, authenticated;
grant execute on function private.note_refund_result(text, int, boolean, text) to service_role;
grant execute on function public.note_refund_result(text, int, boolean, text) to service_role;
