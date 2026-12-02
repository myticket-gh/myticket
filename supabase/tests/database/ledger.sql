begin;

select plan(6);

-- journal lines must always balance globally
select ok(
  coalesce((select sum(debit_pesewas) = sum(credit_pesewas) from public.ledger_entries), true),
  'ledger debits equal credits after migration backfill'
);

select ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname = 'reconcile_event_money'
  ),
  'reconcile_event_money exists'
);

select ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname = 'event_held_balance_pesewas'
  ),
  'event_held_balance_pesewas exists'
);

select ok(
  exists (
    select 1 from pg_tables where schemaname = 'public' and tablename = 'ledger_journals'
  ),
  'ledger_journals table exists'
);

select ok(
  exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'ledger_account_kind'
  ),
  'ledger_account_kind enum exists'
);

select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where relname = 'ledger_entries'),
  'ledger_entries has forced RLS'
);

select * from finish();
rollback;