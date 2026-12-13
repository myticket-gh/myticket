-- Anon must be able to read a public event without USAGE on schema private.

begin;
select plan(5);

create or replace function pg_temp.as_anon(p_slug text)
returns jsonb
language plpgsql
as $fn$
declare
  result jsonb;
begin
  set local role anon;
  result := public.public_event(p_slug, '');
  reset role;
  return result;
exception
  when others then
    reset role;
    raise;
end;
$fn$;

select lives_ok(
  $$select pg_temp.as_anon('does-not-exist')$$,
  'set role anon; select public.public_event(''does-not-exist'', '''') returns without error'
);

select is(
  (pg_temp.as_anon('does-not-exist') ->> 'found')::boolean,
  false,
  'anon public_event for an unknown slug is found false'
);

select is(
  pg_temp.as_anon('example-highlife') ->> 'title',
  'Highlife Night',
  'anon public_event returns the seeded published event'
);

select ok(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'public_event'
      and pg_get_function_identity_arguments(p.oid) = 'p_slug text, p_key text'
  ),
  'public.public_event(text, text) is security definer'
);

select ok(
  not has_schema_privilege('anon', 'private', 'USAGE'),
  'anon still has no usage on schema private'
);

select * from finish();
rollback;
