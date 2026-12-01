-- Buyer all-in price in pesewas. Immutable: no table access.
-- Golden: 100→10964, 250→27180, 225→24477, 2×250→54360,
-- 2×250 at 10% off→48955, 250 at 20% off→21775, crew of 4 at 900→97909.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to postgres, service_role;

create or replace function private.quote_order_fees(p_lines jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  line jsonb;
  unit_price int;
  qty int;
  admits int;
  discount_bps int;
  discount_fixed int;
  discounted int;
  percent_off int;
  ticket_sum int := 0;
  booking_sum int := 0;
  per_ticket int;
  subtotal int;
  buyer int;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'quote needs at least one line' using errcode = '22023';
  end if;

  for line in select value from jsonb_array_elements(p_lines)
  loop
    unit_price := (line->>'unit_price_pesewas')::int;
    qty := coalesce((line->>'quantity')::int, 1);
    admits := coalesce((line->>'admits_count')::int, 1);
    discount_bps := coalesce((line->>'discount_bps')::int, 0);
    discount_fixed := coalesce((line->>'discount_pesewas')::int, 0);

    if unit_price < 0 or qty < 1 or admits < 1 or discount_bps < 0 or discount_fixed < 0 then
      raise exception 'invalid fee line' using errcode = '22023';
    end if;
    if discount_bps > 10000 then
      raise exception 'discount cannot exceed the ticket price' using errcode = '22023';
    end if;

    percent_off := round((unit_price::numeric * discount_bps) / 10000)::int;
    discounted := greatest(0, unit_price - percent_off - discount_fixed);
    ticket_sum := ticket_sum + discounted * qty;

    if discounted > 0 then
      per_ticket := round((discounted::numeric * 6) / 100)::int + 150 * admits;
      booking_sum := booking_sum + per_ticket * qty;
    end if;
  end loop;

  subtotal := ticket_sum + booking_sum;
  if subtotal = 0 then
    buyer := 0;
  else
    buyer := round((subtotal::numeric * 10000) / 9805)::int;
  end if;

  return jsonb_build_object(
    'ticket_pesewas', ticket_sum,
    'booking_fee_pesewas', booking_sum,
    'subtotal_pesewas', subtotal,
    'payment_fee_pesewas', buyer - subtotal,
    'buyer_total_pesewas', buyer,
    'free', buyer = 0
  );
end;
$$;

revoke all on function private.quote_order_fees(jsonb) from public, anon, authenticated;
grant execute on function private.quote_order_fees(jsonb) to postgres, service_role;

create or replace function public.quote_order_fees(p_lines jsonb)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select private.quote_order_fees(p_lines);
$$;

revoke all on function public.quote_order_fees(jsonb) from public, anon, authenticated;
grant execute on function public.quote_order_fees(jsonb) to service_role;
