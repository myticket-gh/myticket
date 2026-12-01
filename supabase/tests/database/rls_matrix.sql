begin;

select plan(
  (select count(*)::int
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and c.relname not like 'pg_%')
);

select ok(
  c.relrowsecurity,
  format('RLS enabled on public.%I', c.relname)
)
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and c.relname not like 'pg_%'
order by c.relname;

select * from finish();
rollback;