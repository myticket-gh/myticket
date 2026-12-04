-- A stop RPC error retries. The third consecutive error for one payment
-- is the only one that asks the worker to mark the refund needs_attention.
-- A later stop that the database can read clears the count, including a
-- not_released or not_found answer, so one good read starts the three again.

alter table public.payments
  add column if not exists post_release_stop_failures integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'payments_post_release_stop_failures_nonnegative'
      and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_post_release_stop_failures_nonnegative
      check (post_release_stop_failures >= 0);
  end if;
end $$;

create or replace function public.record_post_release_refund_for_payment(
  p_reference text, p_amount int, p_paystack_balance int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_payment uuid;
  v_order uuid;
begin
  select p.id, p.order_id into v_payment, v_order
  from public.payments p
  where p.reference = p_reference
  for update;

  if v_payment is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update public.payments
  set post_release_stop_failures = 0
  where id = v_payment;

  if v_order is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  return public.record_post_release_refund(v_order, p_amount, p_paystack_balance);
end;
$fn$;

create or replace function public.note_post_release_stop_error(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_payment uuid;
  v_attempts int;
begin
  select p.id into v_payment
  from public.payments p
  where p.reference = p_reference
  for update;

  if v_payment is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update public.payments
  set post_release_stop_failures = post_release_stop_failures + 1
  where id = v_payment
  returning post_release_stop_failures into v_attempts;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'attempts', v_attempts,
    'escalate', v_attempts >= 3
  );
end;
$fn$;

revoke all on function public.record_post_release_refund_for_payment(text, int, int) from public, anon, authenticated;
revoke all on function public.note_post_release_stop_error(text) from public, anon, authenticated;

grant execute on function public.record_post_release_refund_for_payment(text, int, int) to service_role;
grant execute on function public.note_post_release_stop_error(text) to service_role;
