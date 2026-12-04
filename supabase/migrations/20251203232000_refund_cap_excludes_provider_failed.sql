-- A refund Paystack already failed is still owed, but it is not money sent.
-- Leave it out of the ticket-price cap so a manual re-issue is not blocked.
-- A cancelled refund stays out. A failed send, and needs_attention with no
-- Paystack failure, still count.

create or replace function private.guard_ticket_refund_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap int;
  v_sum int;
begin
  if new.order_id is null or new.includes_fees is true or new.status = 'cancelled' then
    return new;
  end if;
  select ticket_pesewas into v_cap
  from public.orders
  where id = new.order_id
  for update;
  select coalesce(sum(amount_pesewas), 0)::int into v_sum
  from public.refunds
  where order_id = new.order_id
    and includes_fees is not true
    and status is distinct from 'cancelled'
    and not (
      status = 'needs_attention'
      and provider_status is not null
      and provider_status in ('failed', 'needs-attention')
    );
  if coalesce(v_sum, 0) + coalesce(new.amount_pesewas, 0) > coalesce(v_cap, 0) then
    raise exception 'refund cap exceeded' using errcode = '23514';
  end if;
  return new;
end;
$$;
