-- The sales fixture publishes two events with a direct status update.
-- A superuser is allowed past the publish guard, so this drops to a role that is not.

begin;
select plan(3);

do $$
begin
  if (select rolsuper from pg_roles where rolname = current_user) then
    if not exists (select 1 from pg_roles where rolname = 'publish_writer') then
      create role publish_writer nologin bypassrls;
    end if;
    grant select, update on public.events to publish_writer;
  end if;
end $$;

create or replace function pg_temp.publish_sales_fixtures()
returns void
language plpgsql
as $fn$
begin
  if exists (select 1 from pg_roles where rolname = 'publish_writer') then
    execute 'set local role publish_writer';
  end if;
  perform set_config('myticket.allow_publish', 'on', true);

  update public.events
  set status = 'published', ends_at = now() + interval '30 days'
  where id = '77777777-7777-7777-7777-777777777777';

  update public.events
  set status = 'published', visibility = 'public', is_example = true
  where id = '66666666-6666-6666-6666-666666666666';
  perform set_config('myticket.allow_publish', 'off', true);

  if exists (select 1 from pg_roles where rolname = 'publish_writer') then
    execute 'reset role';
  end if;
end;
$fn$;

select lives_ok(
  'select pg_temp.publish_sales_fixtures()',
  'a non-superuser can publish the sales fixture events'
);

select is(
  (select status from public.events where id = '77777777-7777-7777-7777-777777777777'),
  'published',
  'the paid-sale fixture event is published'
);

select is(
  (select status from public.events where id = '66666666-6666-6666-6666-666666666666'),
  'published',
  'the example fixture event is published'
);

select * from finish();
rollback;
