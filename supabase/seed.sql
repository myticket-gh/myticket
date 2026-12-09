-- Example-labelled sample data only (D-24). Fixed UUIDs for local RLS tests.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'example-organiser-a@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'example-organiser-b@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'example-buyer-c@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
   '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1","email":"example-organiser-a@example.test"}',
   'email', now(), now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
   '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2","email":"example-organiser-b@example.test"}',
   'email', now(), now(), now()),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', 'cccccccc-cccc-cccc-cccc-ccccccccccc3',
   '{"sub":"cccccccc-cccc-cccc-cccc-ccccccccccc3","email":"example-buyer-c@example.test"}',
   'email', now(), now(), now())
on conflict do nothing;

-- on_auth_user_created may add placeholder profiles; replace with fixed test IDs
delete from public.profiles
where user_id in (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3'
);

insert into public.profiles (id, user_id, display_name, role)
values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Organiser A', 'organiser'),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'Organiser B', 'organiser'),
  ('33333333-3333-3333-3333-333333333333', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'Buyer C', 'buyer')
on conflict (user_id) do update
set id = excluded.id,
    display_name = excluded.display_name,
    role = excluded.role;

insert into public.organizers (id, owner_profile_id, slug, display_name)
values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'example-a', 'Collective A'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'example-b', 'Collective B')
on conflict (id) do nothing;

insert into public.organizer_members (organizer_id, profile_id, role)
values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'owner')
on conflict do nothing;

insert into public.events (id, organizer_id, title, slug, status, starts_at)
values
  ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Night A', 'example-night-a', 'draft', now() + interval '30 days'),
  ('77777777-7777-7777-7777-777777777777', '55555555-5555-5555-5555-555555555555', 'Night B', 'example-night-b', 'draft', now() + interval '30 days')
on conflict (id) do nothing;

-- Sample row only. A held or paid order with no event raises not_on_sale.
insert into public.orders (id, organizer_id, buyer_profile_id, status)
values
  ('88888888-8888-8888-8888-888888888888', '44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'example')
on conflict (id) do nothing;

-- Published example events for the public page. Dates are after December 2026.
-- One transaction: the publish guard allows this insert only while the flag is on.
begin;
select set_config('myticket.allow_publish', 'on', true);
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
select set_config('myticket.allow_publish', 'off', true);
commit;

insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count, sort_order)
values
  ('b1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'General', 10000, 80, 1, 1),
  ('b1111111-1111-4111-8111-111111111112', 'a1111111-1111-4111-8111-111111111111', 'Regular', 25000, 40, 1, 2),
  ('b1111111-1111-4111-8111-111111111113', 'a1111111-1111-4111-8111-111111111111', 'Crew of 4', 90000, 10, 4, 3),
  ('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'Free entry', 0, 100, 1, 1),
  ('b3333333-3333-4333-8333-333333333333', 'a3333333-3333-4333-8333-333333333333', 'General', 10000, 10, 1, 1),
  ('b4444444-4444-4444-8444-444444444444', 'a4444444-4444-4444-8444-444444444444', 'General', 10000, 20, 1, 1)
on conflict (id) do nothing;