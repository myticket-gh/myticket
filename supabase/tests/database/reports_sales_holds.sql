-- 017. Reports and sales holds are stored, and direct table reads stay closed.
begin;
select plan(4);

select ok(
  to_regprocedure('public.submit_event_report(uuid,text,text,text)') is not null,
  'submit_event_report exists'
);

select ok(
  to_regclass('public.sales_holds') is not null
    and not has_table_privilege('anon', 'public.sales_holds', 'SELECT')
    and not has_table_privilege('authenticated', 'public.sales_holds', 'SELECT'),
  'anon and authenticated cannot read sales_holds'
);

select ok(
  not has_function_privilege('anon', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE'),
  'only service_role can execute submit_event_report'
);

select ok(
  not has_function_privilege('anon', 'private.sales_held(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.sales_held(uuid,uuid)', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.sales_held(uuid,uuid)', 'EXECUTE'),
  'private.sales_held is not executable by anon, authenticated, or service_role'
);

select * from finish();
rollback;
