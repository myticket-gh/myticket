-- 063b account security and privacy.
-- Hashed codes only. Delivery is an outbox row, not a claim that a message left the server.
-- Phone numbers stay non-unique (060a stores them unverified).
-- A recent Google sign-in does not skip Confirm it's you (D-87). The sx1p frame says otherwise; the server follows D-87.
-- Delete still requires a delete_account step-up even though da1 only draws "Type DELETE".

alter table public.profiles
  add column if not exists deleted_at timestamptz;

comment on column public.profiles.phone is
  'Not unique. 060a saves it unverified. 063b does not add a unique rule.';

alter table public.stepup_tokens
  add column if not exists spent_at timestamptz;

comment on column public.stepup_tokens.spent_at is
  'Set when a verified account step-up is used for its one action. A confirm lasts 10 minutes.';

create table public.phone_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  new_phone text not null,
  old_phone text,
  whatsapp_code_hash text,
  whatsapp_code_salt text,
  whatsapp_expires_at timestamptz,
  whatsapp_attempts int not null default 0,
  whatsapp_verified_at timestamptz,
  email_code_hash text,
  email_code_salt text,
  email_expires_at timestamptz,
  email_attempts int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create index phone_change_requests_profile_idx
  on public.phone_change_requests (profile_id, created_at desc);

create table public.email_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  old_email text not null,
  new_email text not null,
  code_hash text,
  code_salt text,
  code_expires_at timestamptz,
  code_attempts int not null default 0,
  verified_at timestamptz,
  undo_token_hash text,
  undo_expires_at timestamptz,
  undone_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create index email_change_requests_profile_idx
  on public.email_change_requests (profile_id, created_at desc);

create unique index email_change_requests_undo_idx
  on public.email_change_requests (undo_token_hash)
  where undo_token_hash is not null;

create table public.account_payout_pauses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  organizer_id uuid not null references public.organizers (id),
  pause_until timestamptz not null,
  reason text not null,
  freeze_id uuid,
  created_at timestamptz not null default pg_catalog.now()
);

create index account_payout_pauses_until_idx
  on public.account_payout_pauses (pause_until);

alter table public.phone_change_requests enable row level security;
alter table public.email_change_requests enable row level security;
alter table public.account_payout_pauses enable row level security;

revoke all on table public.phone_change_requests from public, anon, authenticated, service_role;
revoke all on table public.email_change_requests from public, anon, authenticated, service_role;
revoke all on table public.account_payout_pauses from public, anon, authenticated, service_role;

create function private.account_profile()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.user_id = (select auth.uid())
    and p.deleted_at is null
$$;

revoke all on function private.account_profile() from public, anon, authenticated, service_role;

create function private.account_ghana_mobile(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text;
  v_national text;
begin
  v_digits := pg_catalog.regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if v_digits ~ '^233[0-9]{9}$' then
    v_national := pg_catalog.substr(v_digits, 4, 9);
  elsif v_digits ~ '^0[0-9]{9}$' then
    v_national := pg_catalog.substr(v_digits, 2, 9);
  elsif v_digits ~ '^[0-9]{9}$' then
    v_national := v_digits;
  else
    return null;
  end if;
  if v_national !~ '^(20|23|24|25|26|27|28|50|53|54|55|56|57|59)[0-9]{7}$' then
    return null;
  end if;
  return '+233' || v_national;
end;
$$;

revoke all on function private.account_ghana_mobile(text) from public, anon, authenticated, service_role;

create function private.account_issue_code()
returns table (code text, salt text, hash text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bytes bytea;
  v_code text;
  v_salt text;
  v_hash text;
begin
  v_bytes := extensions.gen_random_bytes(4);
  v_code := pg_catalog.lpad((pg_catalog.mod(
    pg_catalog.get_byte(v_bytes, 0)::bigint * 16777216
    + pg_catalog.get_byte(v_bytes, 1)::bigint * 65536
    + pg_catalog.get_byte(v_bytes, 2)::bigint * 256
    + pg_catalog.get_byte(v_bytes, 3)::bigint,
    1000000::bigint
  ))::text, 6, '0');
  v_salt := pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_salt || ':' || v_code, 'utf8'), 'sha256'),
    'hex'
  );
  return query select v_code, v_salt, v_hash;
end;
$$;

revoke all on function private.account_issue_code() from public, anon, authenticated, service_role;

create function private.account_code_hash(p_salt text, p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(coalesce(p_salt, '') || ':' || coalesce(p_code, ''), 'utf8'), 'sha256'),
    'hex'
  )
$$;

revoke all on function private.account_code_hash(text, text) from public, anon, authenticated, service_role;

create function private.account_queue(
  p_channel text,
  p_template text,
  p_payload jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.outbox_messages (channel, template_id, payload)
  values (p_channel, p_template, p_payload);
end;
$$;

revoke all on function private.account_queue(text, text, jsonb) from public, anon, authenticated, service_role;

create function private.account_sign_out(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.to_regclass('auth.sessions') is not null then
    delete from auth.sessions where user_id = p_user;
  end if;
  if pg_catalog.to_regclass('auth.refresh_tokens') is not null then
    delete from auth.refresh_tokens where user_id = p_user::text;
  end if;
end;
$$;

revoke all on function private.account_sign_out(uuid) from public, anon, authenticated, service_role;

create function private.account_lift_expired_pauses()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  for v_row in
    select pause.id, pause.freeze_id, pause.profile_id
    from public.account_payout_pauses pause
    where pause.pause_until <= pg_catalog.now()
      and pause.freeze_id is not null
  loop
    update public.payout_freezes
    set lifted_at = pg_catalog.now(),
        lifted_by = v_row.profile_id,
        lift_reason = 'The 24 hour security pause ended.'
    where id = v_row.freeze_id
      and lifted_at is null;
    update public.account_payout_pauses
    set freeze_id = null
    where id = v_row.id;
  end loop;
end;
$$;

revoke all on function private.account_lift_expired_pauses() from public, anon, authenticated, service_role;

create function private.account_pause_payouts(p_profile uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_freeze uuid;
  v_count int := 0;
begin
  perform private.account_lift_expired_pauses();
  for v_org in
    select o.id from public.organizers o where o.owner_profile_id = p_profile
  loop
    v_freeze := null;
    begin
      insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by, source)
      values (
        v_org,
        null,
        'Email change was undone. Payouts are paused for 24 hours.',
        null,
        'system'
      )
      returning id into v_freeze;
    exception
      when unique_violation then
        v_freeze := null;
    end;
    insert into public.account_payout_pauses (profile_id, organizer_id, pause_until, reason, freeze_id)
    values (
      p_profile,
      v_org,
      pg_catalog.now() + interval '24 hours',
      'Email change was undone. Payouts are paused for 24 hours.',
      v_freeze
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function private.account_pause_payouts(uuid) from public, anon, authenticated, service_role;

create function private.account_stepup_action(p_action text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_action in (
    'change_email',
    'add_passkey',
    'set_password',
    'remove_sign_in',
    'delete_account'
  )
$$;

revoke all on function private.account_stepup_action(text) from public, anon, authenticated, service_role;

create function public.account_stepup_start(p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_email text;
  v_phone text;
  v_issued record;
  v_recent int;
begin
  if not private.account_stepup_action(p_action) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  -- D-87: a recent Google sign-in does not count. No shortcut is offered here.
  if exists (
    select 1 from public.stepup_tokens t
    where t.profile_id = v_profile
      and t.action = p_action
      and t.created_at > pg_catalog.now() - interval '60 seconds'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_soon', 'resend_in', 60);
  end if;
  select count(*)::int into v_recent
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = p_action
    and t.created_at > pg_catalog.now() - interval '1 hour';
  if v_recent >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_resends');
  end if;

  update public.stepup_tokens
  set spent_at = coalesce(spent_at, pg_catalog.now()),
      consumed_at = coalesce(consumed_at, pg_catalog.now())
  where profile_id = v_profile
    and action = p_action
    and spent_at is null;

  select * into v_issued from private.account_issue_code();
  insert into public.stepup_tokens (profile_id, code_hash, code_salt, action, expires_at, attempts)
  values (
    v_profile,
    v_issued.hash,
    v_issued.salt,
    p_action,
    pg_catalog.now() + interval '10 minutes',
    0
  );

  select u.email, p.phone into v_email, v_phone
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  perform private.account_queue(
    'email',
    'account_stepup_code',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'code', v_issued.code,
      'action', p_action,
      'delivery', 'queued',
      'text', 'Your My Ticket code is ' || v_issued.code || '. It lasts 10 minutes and works for this change only.'
    )
  );
  if v_phone is not null then
    perform private.account_queue(
      'whatsapp',
      'account_stepup_code',
      pg_catalog.jsonb_build_object(
        'to', v_phone,
        'code', v_issued.code,
        'action', p_action,
        'delivery', 'queued',
        'text', 'Your My Ticket code is ' || v_issued.code || '. It lasts 10 minutes.'
      )
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'delivery', 'queued',
    'resend_in', 60,
    'expires_in', 600
  );
end;
$$;

create function public.account_stepup_verify(p_action text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_token public.stepup_tokens%rowtype;
  v_try text;
  v_left int;
begin
  if not private.account_stepup_action(p_action) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;

  select * into v_token
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = p_action
    and t.code_hash is not null
    and t.spent_at is null
    and t.consumed_at is null
  order by t.created_at desc
  limit 1;

  if v_token.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_token.expires_at is null or v_token.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_token.attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
  end if;

  v_try := private.account_code_hash(v_token.code_salt, pg_catalog.btrim(coalesce(p_code, '')));
  if v_try is distinct from v_token.code_hash then
    update public.stepup_tokens set attempts = attempts + 1 where id = v_token.id;
    v_left := 5 - (v_token.attempts + 1);
    if v_left <= 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code', 'tries_left', v_left);
  end if;

  update public.stepup_tokens
  set consumed_at = pg_catalog.now()
  where id = v_token.id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'grant_until', pg_catalog.now() + interval '10 minutes'
  );
end;
$$;

create function public.account_stepup_ready(p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  if not private.account_stepup_action(p_action) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if exists (
    select 1 from public.stepup_tokens t
    where t.profile_id = v_profile
      and t.action = p_action
      and t.consumed_at is not null
      and t.spent_at is null
      and t.consumed_at > pg_catalog.now() - interval '10 minutes'
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'ready', true);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'ready', false);
end;
$$;

create function public.account_consume_stepup(p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_id uuid;
begin
  if not private.account_stepup_action(p_action) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select t.id into v_id
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = p_action
    and t.consumed_at is not null
    and t.spent_at is null
    and t.consumed_at > pg_catalog.now() - interval '10 minutes'
  order by t.consumed_at desc
  limit 1;
  if v_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
  end if;
  update public.stepup_tokens set spent_at = pg_catalog.now() where id = v_id;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

create function public.phone_change_start(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_phone text;
  v_old text;
  v_email text;
  v_issued record;
  v_id uuid;
  v_recent int;
begin
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  v_phone := private.account_ghana_mobile(p_phone);
  if v_phone is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;
  if exists (
    select 1 from public.phone_change_requests r
    where r.profile_id = v_profile
      and r.completed_at is null
      and r.created_at > pg_catalog.now() - interval '60 seconds'
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_soon', 'resend_in', 60);
  end if;
  select count(*)::int into v_recent
  from public.phone_change_requests r
  where r.profile_id = v_profile
    and r.created_at > pg_catalog.now() - interval '1 hour';
  if v_recent >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_resends');
  end if;

  select p.phone, u.email into v_old, v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  update public.phone_change_requests
  set completed_at = pg_catalog.now()
  where profile_id = v_profile
    and completed_at is null;

  select * into v_issued from private.account_issue_code();
  insert into public.phone_change_requests (
    profile_id, new_phone, old_phone,
    whatsapp_code_hash, whatsapp_code_salt, whatsapp_expires_at
  ) values (
    v_profile, v_phone, v_old,
    v_issued.hash, v_issued.salt, pg_catalog.now() + interval '10 minutes'
  )
  returning id into v_id;

  perform private.account_queue(
    'whatsapp',
    'phone_change_whatsapp',
    pg_catalog.jsonb_build_object(
      'to', v_phone,
      'code', v_issued.code,
      'request_id', v_id,
      'delivery', 'queued',
      'text', 'Your My Ticket code for ' || v_phone || ' is ' || v_issued.code || '. It lasts 10 minutes.'
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'request_id', v_id,
    'phone', v_phone,
    'email', coalesce(v_email, ''),
    'delivery', 'queued',
    'resend_in', 60,
    'expires_in', 600
  );
end;
$$;

create function public.phone_change_verify_whatsapp(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_row public.phone_change_requests%rowtype;
  v_try text;
  v_left int;
  v_issued record;
  v_email text;
begin
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into v_row
  from public.phone_change_requests r
  where r.profile_id = v_profile
    and r.completed_at is null
    and r.whatsapp_verified_at is null
  order by r.created_at desc
  limit 1;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.whatsapp_expires_at is null or v_row.whatsapp_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_row.whatsapp_attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
  end if;

  v_try := private.account_code_hash(v_row.whatsapp_code_salt, pg_catalog.btrim(coalesce(p_code, '')));
  if v_try is distinct from v_row.whatsapp_code_hash then
    update public.phone_change_requests
    set whatsapp_attempts = whatsapp_attempts + 1
    where id = v_row.id;
    v_left := 5 - (v_row.whatsapp_attempts + 1);
    if v_left <= 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code', 'tries_left', v_left);
  end if;

  select * into v_issued from private.account_issue_code();
  update public.phone_change_requests
  set whatsapp_verified_at = pg_catalog.now(),
      email_code_hash = v_issued.hash,
      email_code_salt = v_issued.salt,
      email_expires_at = pg_catalog.now() + interval '10 minutes',
      email_attempts = 0
  where id = v_row.id;

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  perform private.account_queue(
    'email',
    'phone_change_email',
    pg_catalog.jsonb_build_object(
      'to', coalesce(v_email, ''),
      'code', v_issued.code,
      'request_id', v_row.id,
      'delivery', 'queued',
      'text', 'Your My Ticket code to confirm the new number is ' || v_issued.code || '. It lasts 10 minutes.'
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'step', 'email',
    'email', coalesce(v_email, ''),
    'delivery', 'queued'
  );
end;
$$;

create function public.phone_change_verify_email(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_row public.phone_change_requests%rowtype;
  v_try text;
  v_left int;
begin
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into v_row
  from public.phone_change_requests r
  where r.profile_id = v_profile
    and r.completed_at is null
    and r.whatsapp_verified_at is not null
  order by r.created_at desc
  limit 1;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.email_expires_at is null or v_row.email_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_row.email_attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
  end if;

  v_try := private.account_code_hash(v_row.email_code_salt, pg_catalog.btrim(coalesce(p_code, '')));
  if v_try is distinct from v_row.email_code_hash then
    update public.phone_change_requests
    set email_attempts = email_attempts + 1
    where id = v_row.id;
    v_left := 5 - (v_row.email_attempts + 1);
    if v_left <= 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code', 'tries_left', v_left);
  end if;

  update public.profiles set phone = v_row.new_phone where id = v_profile;
  update public.orders
  set buyer_phone = v_row.new_phone
  where buyer_profile_id = v_profile;
  update public.phone_change_requests
  set completed_at = pg_catalog.now()
  where id = v_row.id;

  if v_row.old_phone is not null and v_row.old_phone is distinct from v_row.new_phone then
    perform private.account_queue(
      'whatsapp',
      'phone_change_notice',
      pg_catalog.jsonb_build_object(
        'to', v_row.old_phone,
        'delivery', 'queued',
        'text', 'Your My Ticket number was changed to ' || v_row.new_phone || '. If this was not you, contact support.'
      )
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'phone', v_row.new_phone,
    'delivery', 'queued'
  );
end;
$$;

create function public.email_change_start(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_user uuid;
  v_old text;
  v_new text;
  v_ready uuid;
  v_issued record;
  v_id uuid;
  v_recent int;
  v_open public.email_change_requests%rowtype;
begin
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  v_new := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  if v_new !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or pg_catalog.length(v_new) > 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;

  select p.user_id, pg_catalog.lower(u.email) into v_user, v_old
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.id = v_profile;

  if v_old is not distinct from v_new then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'same_email');
  end if;
  if exists (
    select 1 from auth.users u
    where pg_catalog.lower(u.email) = v_new
      and u.id is distinct from v_user
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'email_taken');
  end if;

  select * into v_open
  from public.email_change_requests r
  where r.profile_id = v_profile
    and r.verified_at is null
    and r.undone_at is null
    and r.new_email = v_new
  order by r.created_at desc
  limit 1;

  if v_open.id is not null then
    if v_open.created_at > pg_catalog.now() - interval '60 seconds' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_soon', 'resend_in', 60);
    end if;
    select * into v_issued from private.account_issue_code();
    update public.email_change_requests
    set code_hash = v_issued.hash,
        code_salt = v_issued.salt,
        code_expires_at = pg_catalog.now() + interval '10 minutes',
        code_attempts = 0,
        created_at = pg_catalog.now()
    where id = v_open.id;
    v_id := v_open.id;
  else
    select count(*)::int into v_recent
    from public.email_change_requests r
    where r.profile_id = v_profile
      and r.created_at > pg_catalog.now() - interval '1 hour';
    if v_recent >= 5 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_resends');
    end if;
    select t.id into v_ready
    from public.stepup_tokens t
    where t.profile_id = v_profile
      and t.action = 'change_email'
      and t.consumed_at is not null
      and t.spent_at is null
      and t.consumed_at > pg_catalog.now() - interval '10 minutes'
    order by t.consumed_at desc
    limit 1;
    if v_ready is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
    end if;
    update public.stepup_tokens set spent_at = pg_catalog.now() where id = v_ready;
    select * into v_issued from private.account_issue_code();
    insert into public.email_change_requests (
      profile_id, old_email, new_email, code_hash, code_salt, code_expires_at
    ) values (
      v_profile, coalesce(v_old, ''), v_new, v_issued.hash, v_issued.salt, pg_catalog.now() + interval '10 minutes'
    )
    returning id into v_id;
  end if;

  perform private.account_queue(
    'email',
    'email_change_code',
    pg_catalog.jsonb_build_object(
      'to', v_new,
      'code', v_issued.code,
      'request_id', v_id,
      'delivery', 'queued',
      'text', 'Your My Ticket code to confirm ' || v_new || ' is ' || v_issued.code || '. It lasts 10 minutes.'
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'request_id', v_id,
    'email', v_new,
    'delivery', 'queued',
    'resend_in', 60,
    'expires_in', 600
  );
end;
$$;

create function public.email_change_verify(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_user uuid;
  v_row public.email_change_requests%rowtype;
  v_try text;
  v_left int;
  v_token text;
  v_token_hash text;
begin
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into v_row
  from public.email_change_requests r
  where r.profile_id = v_profile
    and r.verified_at is null
    and r.undone_at is null
  order by r.created_at desc
  limit 1;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.code_expires_at is null or v_row.code_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_row.code_attempts >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
  end if;

  v_try := private.account_code_hash(v_row.code_salt, pg_catalog.btrim(coalesce(p_code, '')));
  if v_try is distinct from v_row.code_hash then
    update public.email_change_requests
    set code_attempts = code_attempts + 1
    where id = v_row.id;
    v_left := 3 - (v_row.code_attempts + 1);
    if v_left <= 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many', 'tries_left', 0);
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_code', 'tries_left', v_left);
  end if;

  if exists (
    select 1 from auth.users u
    join public.profiles p on p.user_id = u.id
    where pg_catalog.lower(u.email) = v_row.new_email
      and p.id is distinct from v_profile
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'email_taken');
  end if;

  select p.user_id into v_user from public.profiles p where p.id = v_profile;
  update auth.users
  set email = v_row.new_email,
      email_confirmed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_user;

  update auth.identities
  set identity_data = pg_catalog.jsonb_set(
        coalesce(identity_data, '{}'::jsonb),
        '{email}',
        pg_catalog.to_jsonb(v_row.new_email),
        true
      ),
      updated_at = pg_catalog.now()
  where user_id = v_user
    and provider = 'email';

  v_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_token, 'utf8'), 'sha256'),
    'hex'
  );
  update public.email_change_requests
  set verified_at = pg_catalog.now(),
      undo_token_hash = v_token_hash,
      undo_expires_at = pg_catalog.now() + interval '7 days'
  where id = v_row.id;

  perform private.account_queue(
    'email',
    'email_change_notice',
    pg_catalog.jsonb_build_object(
      'to', v_row.old_email,
      'undo_token', v_token,
      'undo_path', '/account/secure/' || v_token,
      'delivery', 'queued',
      'text', 'Your My Ticket email was changed. If this was not you, open /account/secure/' || v_token || ' within 7 days.'
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'email', v_row.new_email,
    'delivery', 'queued'
  );
end;
$$;

create function public.email_change_undo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_row public.email_change_requests%rowtype;
  v_user uuid;
  v_paused int;
begin
  if p_token is null or pg_catalog.length(pg_catalog.btrim(p_token)) < 32 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  v_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(pg_catalog.btrim(p_token), 'utf8'), 'sha256'),
    'hex'
  );
  select * into v_row
  from public.email_change_requests r
  where r.undo_token_hash = v_hash;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.undone_at is not null or v_row.verified_at is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'used');
  end if;
  if v_row.undo_expires_at is null or v_row.undo_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  select p.user_id into v_user from public.profiles p where p.id = v_row.profile_id;
  if v_user is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update auth.users
  set email = v_row.old_email,
      email_confirmed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_user;

  update auth.identities
  set identity_data = pg_catalog.jsonb_set(
        coalesce(identity_data, '{}'::jsonb),
        '{email}',
        pg_catalog.to_jsonb(v_row.old_email),
        true
      ),
      updated_at = pg_catalog.now()
  where user_id = v_user
    and provider = 'email';

  perform private.account_sign_out(v_user);
  v_paused := private.account_pause_payouts(v_row.profile_id);

  update public.email_change_requests
  set undone_at = pg_catalog.now()
  where id = v_row.id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'email', v_row.old_email,
    'payouts_paused', v_paused
  );
end;
$$;

create function public.delete_account(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_user uuid;
  v_ready uuid;
begin
  if p_confirm is distinct from 'DELETE' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'confirm');
  end if;
  v_profile := private.account_profile();
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;

  select t.id into v_ready
  from public.stepup_tokens t
  where t.profile_id = v_profile
    and t.action = 'delete_account'
    and t.consumed_at is not null
    and t.spent_at is null
    and t.consumed_at > pg_catalog.now() - interval '10 minutes'
  order by t.consumed_at desc
  limit 1;
  if v_ready is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'step_up_required');
  end if;
  if exists (
    select 1 from public.organizers o where o.owner_profile_id = v_profile
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'error', 'organiser_owner',
      'message', 'This account owns an organiser page, so it cannot be deleted here. Close or move that page first.'
    );
  end if;

  select p.user_id into v_user from public.profiles p where p.id = v_profile;

  update public.tickets t
  set voided_at = pg_catalog.now(),
      revocation = t.revocation + 1
  from public.orders o
  left join public.events e on e.id = o.event_id
  where t.order_id = o.id
    and o.buyer_profile_id = v_profile
    and t.voided_at is null
    and (e.starts_at is null or e.starts_at > pg_catalog.now());

  update public.profiles
  set display_name = null,
      phone = null,
      deleted_at = pg_catalog.now()
  where id = v_profile;

  update auth.users
  set email = 'deleted+' || v_user::text || '@users.invalid',
      updated_at = pg_catalog.now()
  where id = v_user;

  update auth.identities
  set identity_data = pg_catalog.jsonb_set(
        coalesce(identity_data, '{}'::jsonb),
        '{email}',
        pg_catalog.to_jsonb('deleted+' || v_user::text || '@users.invalid'),
        true
      ),
      updated_at = pg_catalog.now()
  where user_id = v_user
    and provider = 'email';

  update public.stepup_tokens set spent_at = pg_catalog.now() where id = v_ready;
  perform private.account_sign_out(v_user);

  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.account_stepup_start(text) from public, anon;
revoke all on function public.account_stepup_verify(text, text) from public, anon;
revoke all on function public.account_stepup_ready(text) from public, anon;
revoke all on function public.account_consume_stepup(text) from public, anon;
revoke all on function public.phone_change_start(text) from public, anon;
revoke all on function public.phone_change_verify_whatsapp(text) from public, anon;
revoke all on function public.phone_change_verify_email(text) from public, anon;
revoke all on function public.email_change_start(text) from public, anon;
revoke all on function public.email_change_verify(text) from public, anon;
revoke all on function public.email_change_undo(text) from public;
revoke all on function public.delete_account(text) from public, anon;

grant execute on function public.account_stepup_start(text) to authenticated;
grant execute on function public.account_stepup_verify(text, text) to authenticated;
grant execute on function public.account_stepup_ready(text) to authenticated;
grant execute on function public.account_consume_stepup(text) to authenticated;
grant execute on function public.phone_change_start(text) to authenticated;
grant execute on function public.phone_change_verify_whatsapp(text) to authenticated;
grant execute on function public.phone_change_verify_email(text) to authenticated;
grant execute on function public.email_change_start(text) to authenticated;
grant execute on function public.email_change_verify(text) to authenticated;
grant execute on function public.email_change_undo(text) to anon, authenticated;
grant execute on function public.delete_account(text) to authenticated;
