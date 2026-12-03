-- Every refund row gets the same rf- reference the retry worker already sends.
-- New migration only. Reviewed migrations are unchanged.

create or replace function private.assign_refund_reference()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.refund_reference is null then
    new.refund_reference := 'rf-' || new.id::text;
  end if;
  return new;
end;
$$;

drop trigger if exists refunds_assign_reference on public.refunds;
create trigger refunds_assign_reference
  before insert on public.refunds
  for each row execute function private.assign_refund_reference();

create or replace function public.refund_reference_for_payment(p_reference text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.refund_reference
  from public.payments p
  join public.refunds r on r.payment_id = p.id
  where p.reference = p_reference
    and r.refund_reference is not null
  order by r.created_at desc
  limit 1;
$$;

revoke all on function public.refund_reference_for_payment(text) from public, anon, authenticated;
grant execute on function public.refund_reference_for_payment(text) to service_role;
