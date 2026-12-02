-- Require every ledger line to belong to a journal; reject null journal_id at insert.

do $$
begin
  if exists (select 1 from public.ledger_entries where journal_id is null) then
    raise exception 'ledger_entries has rows with null journal_id';
  end if;
end $$;

alter table public.ledger_entries
  alter column journal_id set not null;

comment on function private.post_ledger_journal(text, text, uuid, uuid, uuid, uuid, jsonb) is
  'Idempotent journal poster. On replay, each requested line must match the stored line for the same account_id (at most one line per account per journal).';

create or replace function private.ledger_assert_journal_balanced()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_journal uuid;
  v_debit int;
  v_credit int;
begin
  if tg_op = 'INSERT' and new.journal_id is null then
    raise exception 'ledger entry requires journal_id' using errcode = '23502';
  end if;

  v_journal := coalesce(new.journal_id, old.journal_id);
  if v_journal is null then
    return coalesce(new, old);
  end if;

  select coalesce(sum(debit_pesewas), 0), coalesce(sum(credit_pesewas), 0)
  into v_debit, v_credit
  from public.ledger_entries
  where journal_id = v_journal;
  if v_debit <> v_credit then
    raise exception 'ledger journal % does not balance', v_journal using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;