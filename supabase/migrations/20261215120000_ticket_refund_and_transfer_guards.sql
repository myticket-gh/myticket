-- A refunded order voids its tickets so a later scan fails.
-- A transfer insert is refused after a scan, a void, or a refund.
-- GAP: partly_refunded does not void every ticket on the order. Refund items
-- do not name a ticket, so a partial refund cannot void one ticket from here.

create or replace function private.void_tickets_when_order_refunded()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.status = 'refunded' and old.status is distinct from 'refunded' then
    update public.tickets
    set voided_at = coalesce(voided_at, pg_catalog.now()),
        revocation = revocation + 1
    where order_id = new.id
      and voided_at is null;
  end if;
  return new;
end;
$fn$;

drop trigger if exists orders_void_tickets_on_refund on public.orders;
create trigger orders_void_tickets_on_refund
  after update of status on public.orders
  for each row
  execute function private.void_tickets_when_order_refunded();

create or replace function private.refuse_untransferable_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_void timestamptz;
  v_status text;
  v_admitted boolean;
begin
  select t.voided_at, o.status into v_void, v_status
  from public.tickets t
  left join public.orders o on o.id = t.order_id
  where t.id = new.ticket_id;

  if v_void is not null or v_status = 'refunded' then
    raise exception 'ticket_not_transferable' using errcode = '23514';
  end if;

  select exists (
    select 1 from public.ticket_scans s
    where s.ticket_id = new.ticket_id and s.admitted
  ) into v_admitted;

  if v_admitted then
    raise exception 'ticket_already_used' using errcode = '23514';
  end if;

  return new;
end;
$fn$;

drop trigger if exists ticket_transfers_refuse_used on public.ticket_transfers;
create trigger ticket_transfers_refuse_used
  before insert on public.ticket_transfers
  for each row
  execute function private.refuse_untransferable_ticket();

revoke all on function private.void_tickets_when_order_refunded() from public, anon, authenticated;
revoke all on function private.refuse_untransferable_ticket() from public, anon, authenticated;
