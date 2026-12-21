begin;

create or replace function _063b_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

create or replace function _063b_user(uid uuid, email text) returns void language plpgsql as $$
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    email, extensions.crypt('example-password', extensions.gen_salt('bf')), pg_catalog.now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(),
    '', '', '', ''
  );
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    uid::text, uid,
    pg_catalog.jsonb_build_object('sub', uid::text, 'email', email),
    'email', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
  );
end;
$$;

select plan(46);

select _063b_user('063b0001-0000-0000-0000-000000000001', 'owner@063b.test');
select _063b_user('063b0002-0000-0000-0000-000000000002', 'other@063b.test');
select _063b_user('063b0003-0000-0000-0000-000000000003', 'taken@063b.test');
select _063b_user('063b0004-0000-0000-0000-000000000004', 'seller@063b.test');

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'google-063b-owner',
  '063b0001-0000-0000-0000-000000000001',
  '{"sub":"google-063b-owner","email":"owner@063b.test"}'::jsonb,
  'google',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

update public.profiles
set phone = '+233244123456', display_name = 'Ama Mensah'
where user_id = '063b0001-0000-0000-0000-000000000001';

insert into public.organizers (id, owner_profile_id, slug, display_name)
select '063b0004-0000-0000-0000-000000000014', p.id, '063b-seller', '063b Seller'
from public.profiles p
where p.user_id = '063b0004-0000-0000-0000-000000000004';

select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);
set local role anon;

select throws_ok(
  $$ select public.phone_change_start('+233205550199') $$,
  '42501',
  null,
  'anon cannot start a phone change'
);

select ok(
  not has_function_privilege('anon', 'public.phone_change_start(text)', 'execute'),
  'anon cannot execute phone_change_start'
);
select ok(
  has_function_privilege('anon', 'public.email_change_undo(text)', 'execute'),
  'anon can execute email_change_undo'
);
select ok(
  not has_function_privilege('anon', 'public.delete_account(text)', 'execute'),
  'anon cannot execute delete_account'
);

reset role;

select _063b_as('063b0002-0000-0000-0000-000000000002');
select is(
  (public.phone_change_verify_whatsapp('000000') ->> 'error'),
  'not_found',
  'another signed-in user has no phone-change request'
);

reset role;
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_start('+233205550199') ->> 'delivery'), 'queued', 'owner queues a WhatsApp code');
select is((public.phone_change_start('+233205550199') ->> 'error'), 'too_soon', 'a second phone code inside a minute is refused');

reset role;
update public.phone_change_requests
set created_at = pg_catalog.now() - interval '2 minutes'
where profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');

select _063b_as('063b0001-0000-0000-0000-000000000001');
select is(
  (public.phone_change_verify_whatsapp('000000') ->> 'tries_left'),
  '4',
  'a wrong WhatsApp code leaves 4 tries'
);

reset role;
update public.phone_change_requests
set whatsapp_expires_at = pg_catalog.now() - interval '1 minute'
where completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_whatsapp('000000') ->> 'error'), 'expired', 'an expired WhatsApp code is refused');

reset role;
update public.phone_change_requests
set whatsapp_expires_at = pg_catalog.now() + interval '10 minutes',
    whatsapp_attempts = 5
where completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_whatsapp('000000') ->> 'error'), 'too_many', 'too many WhatsApp tries lock the code');

reset role;
update public.phone_change_requests
set whatsapp_attempts = 0,
    whatsapp_code_salt = 'salt',
    whatsapp_code_hash = pg_catalog.encode(extensions.digest(convert_to('salt:123456', 'utf8'), 'sha256'), 'hex'),
    whatsapp_expires_at = pg_catalog.now() + interval '10 minutes'
where completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');

select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_whatsapp('123456') ->> 'step'), 'email', 'the right WhatsApp code opens the email step');
select is((public.phone_change_verify_whatsapp('123456') ->> 'error'), 'not_found', 'the WhatsApp code cannot be reused');

reset role;
update public.phone_change_requests
set email_code_salt = 'mail',
    email_code_hash = pg_catalog.encode(extensions.digest(convert_to('mail:654321', 'utf8'), 'sha256'), 'hex'),
    email_expires_at = pg_catalog.now() + interval '10 minutes',
    email_attempts = 0
where whatsapp_verified_at is not null
  and completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');

select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_email('000000') ->> 'tries_left'), '4', 'a wrong email code on a phone change leaves 4 tries');

reset role;
update public.phone_change_requests
set email_expires_at = pg_catalog.now() - interval '1 minute'
where completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_email('654321') ->> 'error'), 'expired', 'an expired phone-change email code is refused');

reset role;
update public.phone_change_requests
set email_expires_at = pg_catalog.now() + interval '10 minutes'
where completed_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.phone_change_verify_email('654321') ->> 'ok'), 'true', 'the email code saves the new phone');
select is((public.phone_change_verify_email('654321') ->> 'error'), 'not_found', 'the phone-change email code cannot be reused');

reset role;
select is(
  (select phone from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001'),
  '+233205550199',
  'the profile phone is the new number'
);

select _063b_as('063b0002-0000-0000-0000-000000000002');
select is((public.phone_change_start('+233205550199') ->> 'ok'), 'true', 'a second account can save the same phone');

reset role;
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.email_change_start('fresh@063b.test') ->> 'error'), 'step_up_required', 'email change without Confirm it''s you is refused');
select is((public.account_stepup_start('change_email') ->> 'delivery'), 'queued', 'owner queues a step-up code');

reset role;
select _063b_as('063b0002-0000-0000-0000-000000000002');
select is((public.account_stepup_verify('change_email', '000000') ->> 'error'), 'not_found', 'another user cannot verify this step-up');

reset role;
update public.stepup_tokens
set code_salt = 'step',
    code_hash = pg_catalog.encode(extensions.digest(convert_to('step:112233', 'utf8'), 'sha256'), 'hex'),
    expires_at = pg_catalog.now() + interval '10 minutes',
    attempts = 0,
    consumed_at = null,
    spent_at = null
where profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001')
  and action = 'change_email'
  and spent_at is null
  and consumed_at is null;

select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.account_stepup_verify('change_email', '000000') ->> 'tries_left'), '4', 'a wrong step-up code leaves 4 tries');
select is((public.account_stepup_verify('change_email', '112233') ->> 'ok'), 'true', 'the right step-up code grants 10 minutes');
select is((public.account_stepup_verify('change_email', '112233') ->> 'error'), 'not_found', 'a step-up code cannot be reused');
select is((public.email_change_start('taken@063b.test') ->> 'error'), 'email_taken', 'an email already used by another account is refused');
select is((public.email_change_start('fresh@063b.test') ->> 'delivery'), 'queued', 'a free email queues a code to the new address');

reset role;
update public.email_change_requests
set code_salt = 'mail2',
    code_hash = pg_catalog.encode(extensions.digest(convert_to('mail2:445566', 'utf8'), 'sha256'), 'hex'),
    code_expires_at = pg_catalog.now() + interval '10 minutes',
    code_attempts = 0
where profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001')
  and verified_at is null;

select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.email_change_verify('000000') ->> 'tries_left'), '2', 'a wrong email-change code leaves 2 tries');

reset role;
update public.email_change_requests
set code_expires_at = pg_catalog.now() - interval '1 minute'
where verified_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.email_change_verify('445566') ->> 'error'), 'expired', 'an expired email-change code is refused');

reset role;
update public.email_change_requests
set code_expires_at = pg_catalog.now() + interval '10 minutes',
    code_attempts = 3
where verified_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.email_change_verify('445566') ->> 'error'), 'too_many', 'too many email-change tries lock the code');

reset role;
update public.email_change_requests
set code_attempts = 0
where verified_at is null
  and profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001');
select _063b_as('063b0001-0000-0000-0000-000000000001');
select is((public.email_change_verify('445566') ->> 'ok'), 'true', 'the right code changes the email');

reset role;
select is(
  (select email from auth.users where id = '063b0001-0000-0000-0000-000000000001'),
  'fresh@063b.test',
  'auth email is the new address'
);
select is(
  (select identity_data ->> 'email' from auth.identities where user_id = '063b0001-0000-0000-0000-000000000001' and provider = 'google'),
  'owner@063b.test',
  'Google sign-in stays on the Google account'
);

select _063b_as('063b0002-0000-0000-0000-000000000002');
select is((public.email_change_undo('not-the-token-not-the-token-not-the') ->> 'error'), 'not_found', 'a stranger without the undo token cannot restore the email');

reset role;
select is((public.email_change_undo('not-the-token-not-the-token-not-the') ->> 'error'), 'not_found', 'anon without the token cannot undo');

update public.email_change_requests
set undo_token_hash = pg_catalog.encode(extensions.digest(convert_to('undo-token-undo-token-undo-token-1', 'utf8'), 'sha256'), 'hex'),
    undo_expires_at = pg_catalog.now() + interval '7 days',
    undone_at = null
where profile_id = (select id from public.profiles where user_id = '063b0001-0000-0000-0000-000000000001')
  and new_email = 'fresh@063b.test';

set local role anon;
select is((public.email_change_undo('undo-token-undo-token-undo-token-1') ->> 'email'), 'owner@063b.test', 'anon with the link restores the old email');
select is((public.email_change_undo('undo-token-undo-token-undo-token-1') ->> 'error'), 'used', 'the undo link works once');

reset role;
select is(
  (select email from auth.users where id = '063b0001-0000-0000-0000-000000000001'),
  'owner@063b.test',
  'the old email is back'
);

select _063b_as('063b0004-0000-0000-0000-000000000004');
select is((public.delete_account('DELETE') ->> 'error'), 'step_up_required', 'delete without Confirm it''s you is refused');
select is((public.account_stepup_start('delete_account') ->> 'ok'), 'true', 'organiser owner can ask for a delete code');

reset role;
update public.stepup_tokens
set consumed_at = pg_catalog.now(),
    spent_at = null
where profile_id = (select id from public.profiles where user_id = '063b0004-0000-0000-0000-000000000004')
  and action = 'delete_account';
select _063b_as('063b0004-0000-0000-0000-000000000004');
select is((public.delete_account('DELETE') ->> 'error'), 'organiser_owner', 'an organiser owner cannot delete the account');

reset role;
select _063b_as('063b0002-0000-0000-0000-000000000002');
select is((public.delete_account('nope') ->> 'error'), 'confirm', 'delete requires the word DELETE');
select is((public.account_stepup_start('delete_account') ->> 'ok'), 'true', 'a buyer can ask for a delete code');

reset role;
update public.stepup_tokens
set consumed_at = pg_catalog.now(),
    spent_at = null,
    expires_at = pg_catalog.now() + interval '10 minutes'
where profile_id = (select id from public.profiles where user_id = '063b0002-0000-0000-0000-000000000002')
  and action = 'delete_account';

-- Publishing is blocked except through publish_event. The test role is not a superuser.
do $$ begin perform set_config('myticket.allow_publish', 'on', true); end $$;
insert into public.events (id, organizer_id, title, slug, status, starts_at, ends_at, venue_name)
select '063b0004-0000-0000-0000-000000000024', o.id, '063b Night', '063b-night', 'published', pg_catalog.now() + interval '30 days', pg_catalog.now() + interval '30 days 4 hours', '063b Hall'
from public.organizers o
where o.slug = '063b-seller';
do $$ begin perform set_config('myticket.allow_publish', 'off', true); end $$;

insert into public.orders (id, organizer_id, buyer_profile_id, event_id, status, buyer_name, buyer_phone, buyer_email)
select '063b0002-0000-0000-0000-000000000032', o.id, p.id, '063b0004-0000-0000-0000-000000000024', 'paid', 'Other Buyer', '+233200000000', 'other@063b.test'
from public.organizers o
join public.profiles p on p.user_id = '063b0002-0000-0000-0000-000000000002'
where o.slug = '063b-seller';

insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
select '063b0002-0000-0000-0000-000000000032', o.id, 'mt_063b_delete', 'verified', 10000, 'GHS'
from public.organizers o
where o.slug = '063b-seller';

insert into public.tickets (order_id, buyer_profile_id, event_id, holder_name, public_token, public_key, revocation, seq)
values (
  '063b0002-0000-0000-0000-000000000032',
  (select id from public.profiles where user_id = '063b0002-0000-0000-0000-000000000002'),
  '063b0004-0000-0000-0000-000000000024',
  'Other Buyer',
  '063bpublictoken01',
  '063b-public-key',
  0,
  1
);

select _063b_as('063b0002-0000-0000-0000-000000000002');
select is((public.delete_account('DELETE') ->> 'ok'), 'true', 'a buyer delete anonymises the profile');

reset role;
select ok(
  (select deleted_at is not null and display_name is null and phone is null from public.profiles where user_id = '063b0002-0000-0000-0000-000000000002'),
  'the deleted profile is anonymised'
);
select is(
  (select count(*)::int from public.payments where order_id = '063b0002-0000-0000-0000-000000000032'),
  1,
  'payment records stay after delete'
);
select ok(
  (select voided_at is not null from public.tickets where order_id = '063b0002-0000-0000-0000-000000000032'),
  'an upcoming ticket stops working'
);

select * from finish();
rollback;
