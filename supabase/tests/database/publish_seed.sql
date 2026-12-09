-- A non-superuser must be able to load the published example events from seed.sql.
-- Local Postgres is a superuser, which the publish guard allows through, so this
-- test drops to a role that is not a superuser before running that insert.

begin;
select plan(2);

do $$
begin
  if (select rolsuper from pg_roles where rolname = current_user) then
    if not exists (select 1 from pg_roles where rolname = 'publish_writer') then
      create role publish_writer nologin bypassrls;
    end if;
    grant select, insert on public.events to publish_writer;
  end if;
end $$;

delete from public.ticket_tiers
where event_id in (
  'a1111111-1111-4111-8111-111111111111',
  'a2222222-2222-4222-8222-222222222222',
  'a3333333-3333-4333-8333-333333333333',
  'a4444444-4444-4444-8444-444444444444'
);

delete from public.events
where id in (
  'a1111111-1111-4111-8111-111111111111',
  'a2222222-2222-4222-8222-222222222222',
  'a3333333-3333-4333-8333-333333333333',
  'a4444444-4444-4444-8444-444444444444'
);

create or replace function pg_temp.publish_example_events()
returns void
language plpgsql
as $fn$
begin
  if exists (select 1 from pg_roles where rolname = 'publish_writer') then
    execute 'set local role publish_writer';
  end if;
  perform set_config('myticket.allow_publish', 'on', true);

  insert into public.events (
    id, organizer_id, title, slug, status, starts_at, ends_at, venue_name, description,
    poster_url, is_example, visibility, private_key, published_at
  )
  values
    ('a1111111-1111-4111-8111-111111111111', '44444444-4444-4444-4444-444444444444',
     'Highlife Night', 'example-highlife', 'published',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '30 days' + time '19:00') at time zone 'Africa/Accra',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '30 days' + time '23:00') at time zone 'Africa/Accra',
     'Pavilion, Accra',
     'An evening of live highlife in Accra.',
     '/home/posters/p17.jpg', true, 'public', null, now()),
    ('a2222222-2222-4222-8222-222222222222', '44444444-4444-4444-4444-444444444444',
     'Free Listening Session', 'example-listening', 'published',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '45 days' + time '16:00') at time zone 'Africa/Accra',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '45 days' + time '18:00') at time zone 'Africa/Accra',
     'Yard, Accra',
     'An afternoon listening session.',
     '/home/posters/p18.jpg', true, 'public', null, now()),
    ('a3333333-3333-4333-8333-333333333333', '44444444-4444-4444-4444-444444444444',
     'Sales ended', 'example-ended', 'published',
     '2026-01-01 19:00:00+00', '2026-01-01 23:00:00+00', 'Hall, Accra',
     'An evening in Accra.',
     '/home/posters/p11.jpg', true, 'public', null, now()),
    ('a4444444-4444-4444-8444-444444444444', '44444444-4444-4444-4444-444444444444',
     'Private listening', 'example-private', 'published',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '60 days' + time '19:00') at time zone 'Africa/Accra',
     (date_trunc('day', now() at time zone 'Africa/Accra') + interval '60 days' + time '22:00') at time zone 'Africa/Accra',
     'Room, Accra',
     'Only people with the private link should see the tickets.',
     '/home/posters/p08.jpg', true, 'private', 'example-private-key', now())
  on conflict (id) do nothing;
  perform set_config('myticket.allow_publish', 'off', true);

  if exists (select 1 from pg_roles where rolname = 'publish_writer') then
    execute 'reset role';
  end if;
end;
$fn$;

select lives_ok(
  'select pg_temp.publish_example_events()',
  'a non-superuser can insert the four published example events'
);

select is(
  (select count(*)::int from public.events
    where status = 'published'
      and id in (
        'a1111111-1111-4111-8111-111111111111',
        'a2222222-2222-4222-8222-222222222222',
        'a3333333-3333-4333-8333-333333333333',
        'a4444444-4444-4444-8444-444444444444'
      )),
  4,
  'the four example events are published'
);

select * from finish();
rollback;
