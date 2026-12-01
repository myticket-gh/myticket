begin;
select plan(10);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":10000,"quantity":1,"admits_count":1}]'::jsonb)->>'buyer_total_pesewas')::int,
  10964,
  'GH¢100 → 10964 pesewas'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":25000,"quantity":1,"admits_count":1}]'::jsonb)->>'buyer_total_pesewas')::int,
  27180,
  'GH¢250 → 27180 pesewas'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":22500,"quantity":1,"admits_count":1}]'::jsonb)->>'buyer_total_pesewas')::int,
  24477,
  'GH¢225 → 24477 pesewas'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":25000,"quantity":2,"admits_count":1}]'::jsonb)->>'buyer_total_pesewas')::int,
  54360,
  '2 × GH¢250 → 54360 pesewas'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":25000,"quantity":2,"admits_count":1,"discount_bps":1000}]'::jsonb)->>'buyer_total_pesewas')::int,
  48955,
  '2 × GH¢250 with 10% off → 48955'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":25000,"quantity":1,"admits_count":1,"discount_bps":2000}]'::jsonb)->>'buyer_total_pesewas')::int,
  21775,
  'GH¢250 with 20% off → 21775'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":90000,"quantity":1,"admits_count":4}]'::jsonb)->>'buyer_total_pesewas')::int,
  97909,
  'Crew of 4 at GH¢900 → 97909'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":90000,"quantity":1,"admits_count":4}]'::jsonb)->>'booking_fee_pesewas')::int,
  6000,
  'Crew booking fee is GH¢60.00'
);

select is(
  (private.quote_order_fees('[{"unit_price_pesewas":25000,"quantity":1,"admits_count":1,"discount_bps":10000}]'::jsonb)->>'buyer_total_pesewas')::int,
  0,
  '100% off coupon is free'
);

select ok(
  not has_function_privilege('anon', 'private.quote_order_fees(jsonb)', 'execute'),
  'anon cannot execute the fee function'
);

select * from finish();
rollback;
