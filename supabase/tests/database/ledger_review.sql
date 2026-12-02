begin;

select plan(8);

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

select * from finish();
rollback;