begin;
select plan(5);

select has_column('public', 'outbox_messages', 'last_error', 'outbox last_error exists');

select ok(
  to_regprocedure('public.finish_email_outbox(uuid,boolean,text,text)') is not null,
  'finish_email_outbox accepts an error'
);

select ok(
  has_function_privilege('service_role', 'public.finish_email_outbox(uuid,boolean,text,text)', 'EXECUTE'),
  'service_role can finish an email'
);

select ok(
  not has_function_privilege('anon', 'public.finish_email_outbox(uuid,boolean,text,text)', 'EXECUTE'),
  'anon cannot finish an email'
);

select ok(
  not has_function_privilege('anon', 'public.apply_refund_event(text,text,text,integer)', 'EXECUTE'),
  'anon cannot apply a refund event'
);

select * from finish();
rollback;
