-- Ticket transfer functions as the sender, the recipient, a signed-in stranger, and anon.
-- Not applied to a hosted database. This file runs inside supabase test db.

begin;
select plan(62);

create or replace function _xfer_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('request.jwt.claim.role', case when uid is null then 'anon' else 'authenticated' end, true);
  if uid is null then
    set local role anon;
  else
    set local role authenticated;
  end if;
end;
$$;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ama@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'kofi@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'stranger@example.test', crypt('example-password', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

update public.profiles
   set display_name = 'Ama Mensah', phone = '0241110000'
 where user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';
update public.profiles
   set display_name = 'Kofi Darko', phone = '0242220000'
 where user_id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2';
update public.profiles
   set display_name = 'Stranger', phone = '0243330000'
 where user_id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3';

insert into public.organizers (id, owner_profile_id, slug, display_name)
select 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', p.id, 'xfer-org', 'Xfer Org'
  from public.profiles p
 where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
on conflict (id) do nothing;

-- Publishing is blocked except through publish_event. The test role is not a superuser.
do $$ begin perform set_config('myticket.allow_publish', 'on', true); end $$;
insert into public.events (id, organizer_id, title, slug, status, starts_at, ends_at, venue_name)
values
  ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5', 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'Accra Sunset Sessions', 'xfer-sunset', 'published', now() + interval '3 days', now() + interval '3 days 4 hours', 'Skybar 25'),
  ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d6', 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'Soon Show', 'xfer-soon', 'published', now() + interval '30 minutes', now() + interval '2 hours', 'Yard');
do $$ begin perform set_config('myticket.allow_publish', 'off', true); end $$;

insert into public.orders (id, organizer_id, event_id, buyer_profile_id, status, buyer_name, buyer_email)
select 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d6', 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5', p.id, 'paid', 'Ama Mensah', 'ama@example.test'
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';
insert into public.orders (id, organizer_id, event_id, buyer_profile_id, status, buyer_name, buyer_email)
select 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d7', 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d6', p.id, 'paid', 'Ama Mensah', 'ama@example.test'
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';
insert into public.orders (id, organizer_id, event_id, buyer_profile_id, status, buyer_name, buyer_email)
select 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d8', 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5', p.id, 'paid', 'Ama Mensah', 'ama@example.test'
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

insert into public.tickets (id, order_id, event_id, buyer_profile_id, holder_name, public_token, public_key, revocation, seq)
select 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d6', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5', p.id, 'Ama Mensah', 'oldtokenoldtokenoldtoken01', 'old-public-key', 0, 0
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';
insert into public.tickets (id, order_id, event_id, buyer_profile_id, holder_name, public_token, public_key, revocation, seq)
select 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d8', 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d7', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d6', p.id, 'Ama Mensah', 'soontokensoontokensoontoken', 'old-soon-key', 0, 0
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';
insert into public.tickets (id, order_id, event_id, buyer_profile_id, holder_name, public_token, public_key, revocation, seq)
select 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d9', 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d8', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5', p.id, 'Ama Mensah', 'usedtokenusedtokenusedtoken', 'old-used-key', 0, 0
  from public.profiles p where p.user_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
values
  ('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'old-private', 'old-backup', 'local'),
  ('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d8', 'old-private', 'old-backup', 'local'),
  ('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d9', 'old-private', 'old-backup', 'local');

insert into public.ticket_scans (ticket_id, client_scan_id, admitted, verdict)
values ('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d9', 'xfer-scan', true, 'valid');

create temp table _fx (k text primary key, v text);
-- _xfer_as switches to anon or authenticated for the rest of the transaction.
grant select, insert, update, delete on table _fx to anon, authenticated, service_role;
insert into _fx (k, v) values
  ('old_token', 'oldtokenoldtokenoldtoken01'),
  ('old_key', 'old-public-key'),
  ('old_rev', '0'),
  ('outbox', (select count(*)::text from public.outbox_messages));

select ok(
  not has_function_privilege('anon', 'public.transfer_ticket(uuid,text)', 'execute'),
  'anon cannot execute transfer_ticket'
);
select ok(
  not has_function_privilege('anon', 'public.cancel_transfer(uuid)', 'execute'),
  'anon cannot execute cancel_transfer'
);
select ok(
  not has_function_privilege('anon', 'public.ticket_transfer_for_reference(text)', 'execute'),
  'anon cannot execute ticket_transfer_for_reference'
);
select ok(
  not has_function_privilege('anon', 'public.my_ticket_transfers()', 'execute'),
  'anon cannot execute my_ticket_transfers'
);
select ok(
  not has_function_privilege('anon', 'public.expire_due_ticket_transfers()', 'execute'),
  'anon cannot execute expire_due_ticket_transfers'
);
select ok(
  not has_function_privilege('anon', 'public.seal_rotated_ticket(text,text,text,text,text,text)', 'execute'),
  'anon cannot execute seal_rotated_ticket'
);
select ok(
  has_function_privilege('anon', 'public.claim_transfer_start(text)', 'execute'),
  'anon can execute claim_transfer_start'
);
select ok(
  has_function_privilege('anon', 'public.claim_transfer_verify(text,text,text)', 'execute'),
  'anon can execute claim_transfer_verify'
);
select ok(
  has_function_privilege('anon', 'public.claim_transfer_lookup(text)', 'execute'),
  'anon can execute claim_transfer_lookup'
);
select ok(
  not has_function_privilege('authenticated', 'public.expire_due_ticket_transfers()', 'execute'),
  'authenticated cannot execute expire_due_ticket_transfers'
);
select ok(
  not has_function_privilege('authenticated', 'public.seal_rotated_ticket(text,text,text,text,text,text)', 'execute'),
  'authenticated cannot execute seal_rotated_ticket'
);

select _xfer_as(null);
select is(
  (public.claim_transfer_lookup('not-a-real-token-not-a-real-token-xxxx'))->>'error',
  'missing',
  'anon lookup of an unknown token is missing'
);
select is(
  (public.claim_transfer_start('not-a-real-token-not-a-real-token-xxxx'))->>'error',
  'unavailable',
  'anon cannot start a claim for an unknown token'
);
select is(
  (public.claim_transfer_verify('not-a-real-token-not-a-real-token-xxxx', '000000', 'Kofi Darko'))->>'error',
  'unavailable',
  'anon cannot verify an unknown token'
);

select _xfer_as('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3');
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'kofi@example.test'))->>'error',
  'not_holder',
  'stranger cannot offer the ticket'
);
select is(
  (public.cancel_transfer('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'))->>'error',
  'missing',
  'stranger cannot cancel a transfer that is not theirs'
);
select is(
  (public.ticket_transfer_for_reference('free_d6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d6'))->>'error',
  'not_holder',
  'stranger cannot read the offer by reference'
);
select is(
  public.my_ticket_transfers(),
  '[]'::jsonb,
  'stranger my_ticket_transfers is empty'
);
select is(
  (public.claim_transfer_lookup('not-a-real-token-not-a-real-token-xxxx'))->>'error',
  'missing',
  'stranger lookup of an unknown token is missing'
);

select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'ama@example.test'))->>'error',
  'not_holder',
  'recipient cannot offer before they hold the ticket'
);
select is(
  (public.my_ticket_transfers()),
  '[]'::jsonb,
  'recipient my_ticket_transfers is empty before a claim'
);

select _xfer_as('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1');
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'ama@example.test'))->>'error',
  'own_contact',
  'sender cannot offer to their own email'
);
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', '0241110000'))->>'error',
  'own_contact',
  'sender cannot offer to their own phone'
);
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d8', 'kofi@example.test'))->>'error',
  'too_late',
  'sender cannot offer inside the one-hour cut-off'
);
select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d9', 'kofi@example.test'))->>'error',
  'ticket_already_used',
  'sender cannot offer a ticket that was scanned'
);
select is(
  (public.ticket_transfer_for_reference('free_d6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d6'))->>'ok',
  'true',
  'sender can read the offer by reference'
);

insert into _fx (k, v)
select 'offer', (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'kofi@example.test'))::text;

select is((select v::jsonb->>'ok' from _fx where k = 'offer'), 'true', 'sender can offer');
select is((select v::jsonb->>'delivery' from _fx where k = 'offer'), 'not_sent', 'offer queues nothing');
select ok((select length(v::jsonb->>'token') >= 32 from _fx where k = 'offer'), 'offer returns an unguessable token once');

select is(
  (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'kofi@example.test'))->>'error',
  'pending',
  'sender cannot offer again while one is pending'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);

select isnt(
  (select public_token from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  (select v from _fx where k = 'old_token'),
  'old public token must have changed'
);
select isnt(
  (select public_key from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  (select v from _fx where k = 'old_key'),
  'old public key must have changed'
);
select cmp_ok(
  (select revocation from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  '>',
  0,
  'revocation bumps when the transfer is offered'
);
select is(
  (select key_id from public.ticket_secrets where ticket_id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  'rotated-pending',
  'offered ticket key is a tombstone until it is sealed'
);
select ok(
  private.pass_for_token('oldtokenoldtokenoldtoken01') is null,
  'old token does not open after the offer'
);
select is(
  (private.pass_for_token((select public_token from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7')))->>'error',
  'transfer_pending',
  'new token does not reveal the private key while the offer is pending'
);
select is(
  (select count(*)::text from public.outbox_messages),
  (select v from _fx where k = 'outbox'),
  'offering does not queue an outbox message'
);

insert into _fx (k, v)
select 'transfer_id', id::text from public.ticket_transfers
 where ticket_id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7' and status = 'pending';

select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
select is(
  (select count(*)::int from public.ticket_transfers),
  1,
  'recipient can read the transfer row'
);
select is(
  (public.cancel_transfer((select v::uuid from _fx where k = 'transfer_id')))->>'error',
  'not_sender',
  'recipient cannot cancel'
);

select _xfer_as('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3');
select is(
  (select count(*)::int from public.ticket_transfers),
  0,
  'stranger cannot read the transfer row'
);
select is(
  (public.cancel_transfer((select v::uuid from _fx where k = 'transfer_id')))->>'error',
  'not_sender',
  'signed-in stranger cannot cancel'
);

select _xfer_as(null);
select is(
  (public.claim_transfer_lookup((select v::jsonb->>'token' from _fx where k = 'offer')))->>'state',
  'pending',
  'anon with the link can see the claim'
);
select ok(
  (public.claim_transfer_start((select v::jsonb->>'token' from _fx where k = 'offer')))->>'test_code' is null,
  'anon start does not return the code'
);
reset role;
update public.ticket_transfers
   set code_sent_at = now() - interval '2 minutes'
 where id = (select v::uuid from _fx where k = 'transfer_id');
select ok(
  (public.claim_transfer_start((select v::jsonb->>'token' from _fx where k = 'offer'), true))->>'test_code' is null,
  'reveal flag is ignored unless the caller is service_role'
);
update public.ticket_transfers
   set code_sent_at = now() - interval '2 minutes'
 where id = (select v::uuid from _fx where k = 'transfer_id');
select set_config('myticket.xfer_token', (select v::jsonb->>'token' from _fx where k = 'offer'), true);
select set_config('request.jwt.claim.role', 'service_role', true);
set local role service_role;
select ok(
  (public.claim_transfer_start(current_setting('myticket.xfer_token', true), true))->>'test_code' ~ '^[0-9]{6}$',
  'service role with the reveal flag returns the test code'
);
reset role;

select set_config('myticket.return_transfer_code', 'on', true);
update public.ticket_transfers
   set code_sent_at = now() - interval '2 minutes'
 where id = (select v::uuid from _fx where k = 'transfer_id');

select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
insert into _fx (k, v)
select 'start', (public.claim_transfer_start((select v::jsonb->>'token' from _fx where k = 'offer')))::text;
select ok(
  (select v::jsonb->>'test_code' from _fx where k = 'start') ~ '^[0-9]{6}$',
  'recipient start stores a code the test may read'
);
select is(
  (select v::jsonb->>'delivery' from _fx where k = 'start'),
  'not_sent',
  'start does not claim a message was sent'
);

select _xfer_as('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3');
select is(
  (public.claim_transfer_verify(
    (select v::jsonb->>'token' from _fx where k = 'offer'),
    '000000',
    'Stranger'
  ))->>'error',
  'wrong_code',
  'stranger with the wrong code cannot claim'
);

select _xfer_as(null);
select is(
  (public.claim_transfer_verify(
    (select v::jsonb->>'token' from _fx where k = 'offer'),
    (select v::jsonb->>'test_code' from _fx where k = 'start'),
    'Kofi Darko'
  ))->>'ok',
  'true',
  'anon with the code claims and sets the name'
);
select is(
  (public.claim_transfer_verify(
    (select v::jsonb->>'token' from _fx where k = 'offer'),
    (select v::jsonb->>'test_code' from _fx where k = 'start'),
    'Kofi Darko'
  ))->>'error',
  'unavailable',
  'a second claim is refused'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);
select set_config('myticket.return_transfer_code', 'off', true);

select is(
  (select holder_name from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  'Kofi Darko',
  'claim sets holder_name'
);
select is(
  (select status from public.ticket_transfers where id = (select v::uuid from _fx where k = 'transfer_id')),
  'claimed',
  'transfer is claimed'
);
select cmp_ok(
  (select revocation from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  '>',
  1,
  'claim bumps revocation again and replaces the key'
);
select ok(
  private.pass_for_token((select v::jsonb->>'token' from _fx where k = 'offer')) is null,
  'the claim link token is not the ticket token'
);

-- Cancel path: a fresh offer, then the sender cancels, then the link is dead and the key rotated.
select _xfer_as('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1');
insert into _fx (k, v)
select 'offer2', (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d8', 'soon@example.test'))::text;

-- The soon event is inside the cut-off, so use the claimed ticket which is now held by the recipient.
-- Offer a third ticket by moving the used one back? The used ticket cannot transfer.
-- Reuse the claimed ticket as the recipient, who is now the holder.

select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
insert into _fx (k, v)
select 'offer3', (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'ama@example.test'))::text;

reset role;
select set_config('request.jwt.claim.role', '', true);
select set_config('request.jwt.claim.sub', '', true);
insert into _fx (k, v)
select 'rev_before_cancel', revocation::text
  from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7';
insert into _fx (k, v)
select 'id3', id::text from public.ticket_transfers
 where ticket_id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7' and status = 'pending';

select _xfer_as('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1');
select is(
  (public.cancel_transfer((select v::uuid from _fx where k = 'id3')))->>'error',
  'not_sender',
  'original sender cannot cancel the new holder''s offer'
);

select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
select is(
  (public.cancel_transfer((select v::uuid from _fx where k = 'id3')))->>'ok',
  'true',
  'current holder can cancel their own pending offer'
);

select _xfer_as(null);
select is(
  (public.claim_transfer_lookup((select v::jsonb->>'token' from _fx where k = 'offer3')))->>'state',
  'used',
  'claim after cancel shows the used link'
);

reset role;
select set_config('request.jwt.claim.role', '', true);
select set_config('request.jwt.claim.sub', '', true);
select cmp_ok(
  (select revocation from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  '>',
  (select v::int from _fx where k = 'rev_before_cancel'),
  'cancel issues a new key for the holder'
);

-- Cut-off expiry. Offer again, then move the deadline into the past.
select _xfer_as('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2');
insert into _fx (k, v)
select 'offer4', (public.transfer_ticket('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'nana@example.test'))::text;

reset role;
select set_config('request.jwt.claim.role', '', true);
select set_config('request.jwt.claim.sub', '', true);
update public.ticket_transfers
   set expires_at = now() - interval '1 minute'
 where status = 'pending'
   and ticket_id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7';
insert into _fx (k, v)
select 'rev_before_expire', revocation::text
  from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7';

select _xfer_as(null);
select is(
  (public.claim_transfer_lookup((select v::jsonb->>'token' from _fx where k = 'offer4')))->>'state',
  'used',
  'claim after the cut-off shows the used link'
);

reset role;
select set_config('request.jwt.claim.role', '', true);
select set_config('request.jwt.claim.sub', '', true);
select is(
  (select status from public.ticket_transfers
    where ticket_id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'
    order by created_at desc limit 1),
  'expired',
  'reading a due transfer expires it'
);
select cmp_ok(
  (select revocation from public.tickets where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7'),
  '>',
  (select v::int from _fx where k = 'rev_before_expire'),
  'expiry issues a new key for the sender'
);
select is(
  (select count(*)::text from public.outbox_messages),
  (select v from _fx where k = 'outbox'),
  'claim, cancel, and expiry queue nothing'
);

select * from finish();
rollback;
