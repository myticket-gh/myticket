begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(8);

insert into public.organizer_members (organizer_id, profile_id, role)
values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'cohost')
on conflict (organizer_id, profile_id) do update set role = 'cohost';

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

insert into public.event_getting_in (event_id, instructions, holders_only)
values ('66666666-6666-6666-6666-666666666666', 'Gate B', true);

select is(
  (select count(*)::int from public.event_getting_in where event_id = '66666666-6666-6666-6666-666666666666'),
  1,
  'owner can read their getting-in text'
);

insert into public.promoter_links (event_id, name, code, opens_count, tickets_count, sales_pesewas)
values ('66666666-6666-6666-6666-666666666666', 'Kofi', 'kofi', 50, 9, 1000);

select is(
  (select opens_count from public.promoter_links where event_id = '66666666-6666-6666-6666-666666666666' and code = 'kofi'),
  0,
  'a member insert cannot set promoter opens'
);

select is(
  (select sales_pesewas from public.promoter_links where event_id = '66666666-6666-6666-6666-666666666666' and code = 'kofi'),
  0::bigint,
  'a member insert cannot set promoter sales'
);

select _rls_test_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2');

select is(
  (select count(*)::int from public.event_getting_in where event_id = '66666666-6666-6666-6666-666666666666'),
  0,
  'another organiser cannot read getting-in text'
);

select throws_ok(
  $$ insert into public.promoter_links (event_id, name, code) values ('66666666-6666-6666-6666-666666666666', 'Other', 'other') $$,
  '42501',
  null,
  'another organiser cannot insert a promoter link'
);

set local role anon;
select throws_ok(
  $$ select count(*) from public.event_getting_in $$,
  '42501',
  null,
  'anon has no grant on getting-in text'
);

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select throws_ok(
  $$ update public.events set whatsapp_sales = false where id = '66666666-6666-6666-6666-666666666666' $$,
  '42501',
  'owner_only',
  'a co-host cannot change WhatsApp sales'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select lives_ok(
  $$ update public.events set whatsapp_sales = false where id = '66666666-6666-6666-6666-666666666666' $$,
  'the owner can change WhatsApp sales'
);

select * from finish();
rollback;
