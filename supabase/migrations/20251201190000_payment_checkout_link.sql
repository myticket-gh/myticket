-- Stores the one Paystack test checkout link for a pending ticket payment.
-- A repeat stores nothing, so the chat cannot start a second charge.

alter table public.payments
  add column if not exists authorization_url text;

create or replace function private.save_payment_authorization(p_reference text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_url is null or p_url not like 'https://checkout.paystack.com/%' then
    return;
  end if;
  update public.payments
     set authorization_url = p_url
   where reference = p_reference
     and status = 'pending'
     and authorization_url is null;
end;
$$;

create or replace function public.save_payment_authorization(p_reference text, p_url text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.save_payment_authorization(p_reference, p_url);
$$;

revoke all on function private.save_payment_authorization(text, text) from public, anon, authenticated;
revoke all on function public.save_payment_authorization(text, text) from public, anon, authenticated;
grant execute on function private.save_payment_authorization(text, text) to service_role;
grant execute on function public.save_payment_authorization(text, text) to service_role;
