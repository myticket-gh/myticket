-- 063a. Owner, another signed-in user, and anon for the account functions.

begin;

create or replace function _rls_test_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

select plan(47);

update public.events
set title = 'Accra Sunset Sessions',
    venue_name = 'Skybar 25 · Accra',
    poster_url = '/home/posters/p17.jpg',
    starts_at = '2026-12-19 19:00:00+00'
where id = '66666666-6666-6666-6666-666666666666';

insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count, sort_order)
values (
  '99999999-9999-9999-9999-999999999999',
  '66666666-6666-6666-6666-666666666666',
  'General',
  25000,
  10,
  1,
  0
);

select ok(
  (
    select count(*) = 7
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'set_saved_event',
        'list_saved_events',
        'set_account_appearance',
        'set_reminder_prefs',
        'list_blocked_organisers',
        'unblock_organiser',
        'submit_feedback'
      )
      and p.prosecdef
      and exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=', 'search_path=""')
      )
  ),
  'account functions are security definer with an empty search_path'
);

select ok(
  not has_function_privilege('anon', 'public.set_saved_event(uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.list_saved_events()', 'execute')
  and not has_function_privilege('anon', 'public.set_account_appearance(text)', 'execute')
  and not has_function_privilege('anon', 'public.set_reminder_prefs(boolean, boolean, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.list_blocked_organisers()', 'execute')
  and not has_function_privilege('anon', 'public.unblock_organiser(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.submit_feedback(text, text, text)', 'execute'),
  'anon cannot execute the account functions'
);

select ok(
  has_function_privilege('authenticated', 'public.set_saved_event(uuid, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.list_saved_events()', 'execute')
  and has_function_privilege('authenticated', 'public.submit_feedback(text, text, text)', 'execute'),
  'a signed-in user can execute the account functions'
);

set local role anon;
select throws_ok(
  $$ select public.set_saved_event('66666666-6666-6666-6666-666666666666', true) $$,
  '42501', null, 'anon cannot save an event'
);
select throws_ok(
  $$ select public.list_saved_events() $$,
  '42501', null, 'anon cannot list saved events'
);
select throws_ok(
  $$ select public.set_account_appearance('dark') $$,
  '42501', null, 'anon cannot set appearance'
);
select throws_ok(
  $$ select public.set_reminder_prefs(true, true, true) $$,
  '42501', null, 'anon cannot set reminders'
);
select throws_ok(
  $$ select public.list_blocked_organisers() $$,
  '42501', null, 'anon cannot list blocked organisers'
);
select throws_ok(
  $$ select public.unblock_organiser('44444444-4444-4444-4444-444444444444') $$,
  '42501', null, 'anon cannot unblock an organiser'
);
select throws_ok(
  $$ select public.submit_feedback('idea', 'Hello', null) $$,
  '42501', null, 'anon cannot send feedback'
);
select throws_ok(
  $$ select count(*) from public.saved_events $$,
  '42501', null, 'anon has no grant on saved events'
);

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is(
  (select email_reminders and whatsapp_reminders and daily_sales_email
   from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  true,
  'reminder columns default on'
);

select is(
  (public.set_account_appearance('dark') ->> 'ok'),
  'true',
  'the owner can save dark appearance'
);
select is(
  (select appearance from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  'dark',
  'appearance is stored on the profile'
);
select is(
  (public.set_account_appearance('neon') ->> 'error'),
  'bad_appearance',
  'a bad appearance value is refused'
);
select is(
  (select appearance from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  'dark',
  'a refused appearance does not change the saved value'
);

select is(
  (public.set_reminder_prefs(null, true, true) ->> 'error'),
  'bad_prefs',
  'a missing reminder value is refused'
);
select is(
  (public.set_reminder_prefs(false, false, false) ->> 'ok'),
  'true',
  'the owner can turn reminders off'
);
select is(
  (select email_reminders or whatsapp_reminders or daily_sales_email
   from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  false,
  'reminder preferences are stored'
);

select is(
  (public.set_saved_event('00000000-0000-0000-0000-000000000099', true) ->> 'error'),
  'not_found',
  'an unknown event is not saved'
);
select is(
  (public.set_saved_event('66666666-6666-6666-6666-666666666666', true) ->> 'ok'),
  'true',
  'the owner can save an event'
);
select is(
  (public.set_saved_event('66666666-6666-6666-6666-666666666666', true) ->> 'ok'),
  'true',
  'saving the same event again is idempotent'
);
select is(
  (select count(*)::int from public.saved_events),
  1,
  'saving twice keeps one row'
);

select is(
  (public.list_saved_events() -> 0 ->> 'title'),
  'Accra Sunset Sessions',
  'the saved list returns the title'
);
select is(
  (public.list_saved_events() -> 0 ->> 'venue'),
  'Skybar 25',
  'the saved list splits the venue'
);
select is(
  (public.list_saved_events() -> 0 ->> 'city'),
  'Accra',
  'the saved list splits the city'
);
select is(
  (public.list_saved_events() -> 0 ->> 'price_pesewas'),
  '27180',
  'the saved list returns the all-in price'
);
select is(
  (public.list_saved_events() -> 0 ->> 'sold_out'),
  'false',
  'an event with seats left is not sold out'
);

select _rls_test_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

select is(
  (select count(*)::int from public.saved_events where profile_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'another signed-in user cannot read the owner saved row'
);
select throws_ok(
  $$ insert into public.saved_events (profile_id, event_id)
     values ('33333333-3333-3333-3333-333333333333', '66666666-6666-6666-6666-666666666666') $$,
  '42501', null,
  'another signed-in user cannot insert the owner saved row'
);
select is(
  (public.set_saved_event('66666666-6666-6666-6666-666666666666', true) ->> 'ok'),
  'true',
  'another signed-in user can save the event on their own account'
);
select is(
  (public.list_saved_events() -> 0 ->> 'event_id'),
  '66666666-6666-6666-6666-666666666666',
  'the other user lists only their own save'
);

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is(
  (select count(*)::int from public.saved_events),
  1,
  'the owner still sees only their own save'
);

select is(
  (public.unblock_organiser('44444444-4444-4444-4444-444444444444') ->> 'error'),
  'not_blocked',
  'unblocking someone who is not blocked does not pretend it worked'
);

select lives_ok(
  $$ insert into public.blocked_organisers (profile_id, organizer_id, source, created_at)
     values (
       '33333333-3333-3333-3333-333333333333',
       '44444444-4444-4444-4444-444444444444',
       'report',
       '2026-11-12 08:00:00+00'
     ) $$,
  'the owner can record a block from a report'
);
select is(
  (public.list_blocked_organisers() -> 0 ->> 'name'),
  'Collective A',
  'the blocked list returns the organiser name'
);
select is(
  (public.list_blocked_organisers() -> 0 ->> 'source'),
  'report',
  'the blocked list returns the report source'
);
select is(
  (public.unblock_organiser('44444444-4444-4444-4444-444444444444') ->> 'ok'),
  'true',
  'the owner can unblock'
);
select is(
  pg_catalog.jsonb_array_length(public.list_blocked_organisers()),
  0,
  'the blocked list is empty after unblock'
);
select is(
  (public.unblock_organiser('44444444-4444-4444-4444-444444444444') ->> 'error'),
  'not_blocked',
  'unblocking again reports that they were not blocked'
);

select is(
  (public.submit_feedback('idea', '   ', null) ->> 'error'),
  'empty',
  'empty feedback is refused'
);
select is(
  (public.submit_feedback('nope', 'A real note', null) ->> 'error'),
  'bad_topic',
  'an unknown feedback topic is refused'
);
select is(
  (public.submit_feedback('idea', 'Let me pick seats for comedy shows.', null) ->> 'ok'),
  'true',
  'feedback is stored without a screenshot'
);
select throws_ok(
  $$ select count(*) from public.feedback_messages $$,
  '42501', null,
  'the owner has no client access to feedback'
);

reset role;
update public.ticket_tiers
set quantity = 0
where id = '99999999-9999-9999-9999-999999999999';

select _rls_test_as('cccccccc-cccc-cccc-cccc-ccccccccccc3');

select is(
  (public.list_saved_events() -> 0 ->> 'sold_out'),
  'true',
  'an event with no seats left is sold out'
);
select is(
  (public.set_saved_event('66666666-6666-6666-6666-666666666666', false) ->> 'ok'),
  'true',
  'the owner can unsave'
);
select is(
  (select count(*)::int from public.saved_events where profile_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'unsave removes the row'
);

select * from finish();
rollback;
