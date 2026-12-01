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
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Example Organiser A', 'organiser'),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'Example Organiser B', 'organiser'),
  ('33333333-3333-3333-3333-333333333333', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'Example Buyer C', 'buyer')
on conflict (user_id) do update
set id = excluded.id,
    display_name = excluded.display_name,
    role = excluded.role;

insert into public.organizers (id, owner_profile_id, slug, display_name)
values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'example-a', 'Example Collective A'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'example-b', 'Example Collective B')
on conflict (id) do nothing;

insert into public.organizer_members (organizer_id, profile_id, role)
values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'owner')
on conflict do nothing;

insert into public.events (id, organizer_id, title, slug, status, starts_at)
values
  ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night A', 'example-night-a', 'draft', now() + interval '30 days'),
  ('77777777-7777-7777-7777-777777777777', '55555555-5555-5555-5555-555555555555', 'Example Night B', 'example-night-b', 'draft', now() + interval '30 days')
on conflict (id) do nothing;

insert into public.orders (id, organizer_id, buyer_profile_id)
values
  ('88888888-8888-8888-8888-888888888888', '44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333')
on conflict (id) do nothing;