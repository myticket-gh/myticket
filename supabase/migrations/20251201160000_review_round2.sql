-- Empty search_path on the foundations helpers, and a retry record for a failed Paystack refund.

alter function private.current_profile_id() set search_path = '';
alter function private.is_platform_admin() set search_path = '';
alter function private.organizer_ids_for_profile() set search_path = '';
alter function private.audit_log_insert_svc(uuid, text, text, text, jsonb) set search_path = '';
alter function private.sweep_expired_outbox_leases() set search_path = '';
alter function private.handle_new_user() set search_path = '';

alter table public.refunds
  add column if not exists tries int not null default 0,
  add column if not exists next_try_at timestamptz;

create or replace function private.note_refund_result(p_reference text, p_amount int, p_ok boolean)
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
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_refund from public.refunds where payment_id = v_payment.id order by created_at desc limit 1;
  if p_ok then
    if v_refund.id is null then
      insert into public.refunds (payment_id, amount_pesewas, includes_fees, reason, status, tries, next_try_at)
      values (v_payment.id, coalesce(p_amount, 0), true, 'paystack_refund', 'sent', 1, null);
    else
      update public.refunds set status = 'sent', next_try_at = null where id = v_refund.id;
    end if;
    return jsonb_build_object('ok', true, 'status', 'sent');
  end if;
  v_tries := coalesce(v_refund.tries, 0) + 1;
  if v_refund.id is null then
    insert into public.refunds (payment_id, amount_pesewas, includes_fees, reason, status, tries, next_try_at)
    values (
      v_payment.id,
      coalesce(p_amount, 0),
      true,
      'paystack_refund',
      'failed',
      v_tries,
      pg_catalog.now() + make_interval(mins => least(60, power(2, v_tries))::int)
    );
  else
    update public.refunds
    set status = 'failed',
        tries = v_tries,
        next_try_at = pg_catalog.now() + make_interval(mins => least(60, power(2, v_tries))::int)
    where id = v_refund.id;
  end if;
  return jsonb_build_object('ok', true, 'status', 'failed', 'tries', v_tries);
end;
$$;

create or replace function private.list_due_refunds()
returns table (reference text, amount_pesewas int, tries int)
language sql
security definer
set search_path = ''
as $$
  select p.reference, r.amount_pesewas, r.tries
  from public.refunds r
  join public.payments p on p.id = r.payment_id
  where r.status = 'failed'
    and p.reference is not null
    and (r.next_try_at is null or r.next_try_at <= pg_catalog.now())
  order by r.next_try_at
  limit 20;
$$;

create or replace function private.list_failed_refunds()
returns table (reference text, amount_pesewas int, tries int)
language sql
security definer
set search_path = ''
as $$
  select p.reference, r.amount_pesewas, r.tries
  from public.refunds r
  join public.payments p on p.id = r.payment_id
  where r.status = 'failed'
    and p.reference is not null
  order by r.created_at desc
  limit 20;
$$;

create or replace function public.note_refund_result(p_reference text, p_amount int, p_ok boolean)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.note_refund_result(p_reference, p_amount, p_ok);
$$;

create or replace function public.list_due_refunds()
returns table (reference text, amount_pesewas int, tries int)
language sql
security invoker
set search_path = ''
as $$
  select * from private.list_due_refunds();
$$;

create or replace function public.list_failed_refunds()
returns table (reference text, amount_pesewas int, tries int)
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

revoke all on function private.note_refund_result(text, int, boolean) from public, anon, authenticated;
revoke all on function public.note_refund_result(text, int, boolean) from public, anon, authenticated;
grant execute on function private.note_refund_result(text, int, boolean) to service_role;
grant execute on function public.note_refund_result(text, int, boolean) to service_role;

revoke all on function private.list_due_refunds() from public, anon, authenticated;
revoke all on function public.list_due_refunds() from public, anon, authenticated;
grant execute on function private.list_due_refunds() to service_role;
grant execute on function public.list_due_refunds() to service_role;

revoke all on function private.list_failed_refunds() from public, anon;
revoke all on function public.list_failed_refunds() from public, anon;
grant execute on function private.list_failed_refunds() to service_role;
grant execute on function public.list_failed_refunds() to authenticated, service_role;
