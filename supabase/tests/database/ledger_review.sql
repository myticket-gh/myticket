begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(10);

select ok(
  not has_function_privilege('anon', 'private.ledger_post_refund_by_id(uuid)', 'EXECUTE'),
  'anon cannot execute private.ledger_post_refund_by_id'
);

select ok(
  not has_function_privilege('authenticated', 'private.ledger_post_refund_by_id(uuid)', 'EXECUTE'),
  'authenticated cannot execute private.ledger_post_refund_by_id'
);

select ok(
  not has_function_privilege('anon', 'private.ledger_post_refund_recorded()', 'EXECUTE'),
  'anon cannot execute private.ledger_post_refund_recorded'
);

select ok(
  not has_function_privilege('authenticated', 'private.ledger_post_refund_recorded()', 'EXECUTE'),
  'authenticated cannot execute private.ledger_post_refund_recorded'
);

select ok(
  not has_function_privilege('anon', 'public.organizer_money_summary(uuid)', 'EXECUTE'),
  'anon cannot execute organizer_money_summary'
);

select ok(
  not has_function_privilege('public', 'public.organizer_money_summary(uuid)', 'EXECUTE'),
  'public role cannot execute organizer_money_summary'
);

select ok(
  not has_function_privilege('anon', 'public.organizer_event_money(uuid)', 'EXECUTE'),
  'anon cannot execute organizer_event_money'
);

select ok(
  exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
  where c.relname = 'ledger_entries' and t.tgname = 'ledger_entries_journal_balanced'
  ),
  'ledger journal balance trigger exists'
);

select ok(
  (select attnotnull from pg_attribute
   where attrelid = 'public.ledger_entries'::regclass and attname = 'journal_id' and not attisdropped),
  'ledger_entries.journal_id is NOT NULL'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select throws_ok(
  $$ select public.organizer_money_summary('55555555-5555-5555-5555-555555555555'::uuid) $$,
  '42501',
  null,
  'organiser A cannot read organiser B money summary'
);

select * from finish();
rollback;