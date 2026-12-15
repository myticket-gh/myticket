-- Ticket transfers (062). Not applied to any hosted database.
-- Offer, claim, cancel, and the 1-hour cut-off. The 057 refuse-used trigger stays.
-- No message is queued. Email and WhatsApp delivery are out of scope.
-- There is no transfer-count limit.
-- Cut-off is events.starts_at minus 1 hour. No session table exists, so that
-- start is the first covered session (D-113). Due rows expire on read, and
-- expire_due_ticket_transfers is for the existing minute cron.

alter table public.ticket_transfers
  add column if not exists sender_id uuid references public.profiles (id),
  add column if not exists recipient_email text,
  add column if not exists recipient_phone text,
  add column if not exists recipient_name text,
  add column if not exists recipient_profile_id uuid references public.profiles (id),
  add column if not exists status text,
  add column if not exists claim_token_hash text,
  add column if not exists code_hash text,
  add column if not exists attempts int not null default 0,
  add column if not exists resends int not null default 0,
  add column if not exists code_sent_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists claimed_at timestamptz,
  add column if not exists cancelled_at timestamptz;

alter table public.ticket_transfers drop constraint if exists ticket_transfers_status_chk;
alter table public.ticket_transfers
  add constraint ticket_transfers_status_chk
  check (status is null or status in ('pending', 'claimed', 'cancelled', 'expired'));

alter table public.ticket_transfers drop constraint if exists ticket_transfers_attempts_chk;
alter table public.ticket_transfers
  add constraint ticket_transfers_attempts_chk
  check (attempts >= 0 and attempts <= 20 and resends >= 0 and resends <= 20);

alter table public.ticket_transfers drop constraint if exists ticket_transfers_contact_chk;
alter table public.ticket_transfers
  add constraint ticket_transfers_contact_chk
  check (
    status is null
    or recipient_email is not null
    or recipient_phone is not null
  );

create unique index if not exists ticket_transfers_one_pending
  on public.ticket_transfers (ticket_id)
  where status = 'pending';

create unique index if not exists ticket_transfers_token_uidx
  on public.ticket_transfers (claim_token_hash)
  where claim_token_hash is not null;

create index if not exists ticket_transfers_due_idx
  on public.ticket_transfers (expires_at)
  where status = 'pending';

comment on table public.ticket_transfers is
  'Sending one ticket to a friend. Hashes only. No outbox row is written here.';

create or replace function private.transfer_hash(p_text text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_text, 'utf8'), 'sha256'), 'hex');
$$;

create or replace function private.transfer_actor()
returns table (profile_id uuid, email text, phone9 text, display_name text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return;
  end if;
  return query
  select p.id,
         nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(u.email, ''))), ''),
         case
           when pg_catalog.length(pg_catalog.regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 9
             then pg_catalog.right(pg_catalog.regexp_replace(p.phone, '\D', '', 'g'), 9)
           else null
         end,
         nullif(pg_catalog.btrim(coalesce(p.display_name, '')), '')
    from auth.users u
    left join public.profiles p on p.user_id = u.id
   where u.id = v_uid;
end;
$fn$;

create or replace function private.transfer_phone9(p_phone text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select case
    when pg_catalog.length(pg_catalog.regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 9
      then pg_catalog.right(pg_catalog.regexp_replace(p_phone, '\D', '', 'g'), 9)
    else null
  end;
$$;

create or replace function private.transfer_cutoff(p_event_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select e.starts_at - interval '1 hour'
    from public.events e
   where e.id = p_event_id
     and e.starts_at is not null;
$$;

create or replace function private.rotate_ticket_key(p_ticket_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_token text;
  v_public text;
  v_private text;
  v_backup text;
  v_hash text;
begin
  v_token := pg_catalog.encode(extensions.gen_random_bytes(24), 'hex');
  v_public := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  v_private := 'rotated-pending:' || pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  v_backup := 'rotated-pending:' || pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');
  v_hash := pg_catalog.encode(extensions.digest(extensions.gen_random_bytes(16), 'sha256'), 'hex');

  update public.tickets
     set public_token = v_token,
         public_key = v_public,
         revocation = revocation + 1,
         backup_code_hash = v_hash
   where id = p_ticket_id;

  insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
  values (p_ticket_id, v_private, v_backup, 'rotated-pending')
  on conflict (ticket_id) do update
    set private_key_ciphertext = excluded.private_key_ciphertext,
        backup_ciphertext = excluded.backup_ciphertext,
        key_id = excluded.key_id;

  return v_token;
end;
$fn$;

create or replace function private.expire_due_transfers(p_ticket_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row record;
  v_id uuid;
  v_count int := 0;
begin
  for v_row in
    select id
      from public.ticket_transfers
     where status = 'pending'
       and expires_at is not null
       and expires_at <= pg_catalog.now()
       and (p_ticket_id is null or ticket_id = p_ticket_id)
     for update
  loop
    update public.ticket_transfers
       set status = 'expired',
           code_hash = null
     where id = v_row.id
       and status = 'pending'
    returning id into v_id;
    if v_id is not null then
      perform private.rotate_ticket_key(
        (select ticket_id from public.ticket_transfers where id = v_row.id)
      );
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$fn$;

create or replace function private.transfer_first_name(p_name text, p_email text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(pg_catalog.split_part(pg_catalog.btrim(coalesce(p_name, '')), ' ', 1), ''),
    nullif(pg_catalog.initcap(pg_catalog.split_part(pg_catalog.split_part(coalesce(p_email, ''), '@', 1), '.', 1)), ''),
    'Your friend'
  );
$$;

create or replace function private.transfer_ticket(p_ticket_id uuid, p_contact text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_email text;
  v_phone9 text;
  v_buyer uuid;
  v_event uuid;
  v_void timestamptz;
  v_order_status text;
  v_holder uuid;
  v_latest_status text;
  v_latest_sender uuid;
  v_latest_email text;
  v_latest_phone text;
  v_latest_recipient uuid;
  v_contact text;
  v_recipient_email text;
  v_recipient_phone text;
  v_recipient_profile uuid;
  v_cutoff timestamptz;
  v_token text;
  v_hash text;
  v_id uuid;
  v_name text;
  v_admitted boolean;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;
  select a.profile_id, a.email, a.phone9 into v_profile, v_email, v_phone9
    from private.transfer_actor() a;
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;

  perform private.expire_due_transfers(p_ticket_id);

  select t.buyer_profile_id, t.event_id, t.voided_at, o.status, o.buyer_profile_id
    into v_holder, v_event, v_void, v_order_status, v_buyer
    from public.tickets t
    left join public.orders o on o.id = t.order_id
   where t.id = p_ticket_id
   for update of t;

  if v_event is null and v_holder is null and v_void is null and not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select tr.status, tr.sender_id, tr.recipient_email, tr.recipient_phone, tr.recipient_profile_id
    into v_latest_status, v_latest_sender, v_latest_email, v_latest_phone, v_latest_recipient
    from public.ticket_transfers tr
   where tr.ticket_id = p_ticket_id
   order by tr.created_at desc
   limit 1;

  -- A cancelled or expired offer returns to the person who offered it.
  -- A claim moves the ticket to the recipient. The original buyer is the holder only before any of that.
  if v_latest_status = 'claimed' then
    v_holder := v_latest_recipient;
    if v_holder is distinct from v_profile then
      if not (
        (v_email is not null and v_latest_email is not null and v_latest_email = v_email)
        or (v_phone9 is not null and private.transfer_phone9(v_latest_phone) = v_phone9)
      ) then
        return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_holder');
      end if;
    end if;
  elsif v_latest_status in ('pending', 'cancelled', 'expired') then
    if v_latest_sender is distinct from v_profile then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_holder');
    end if;
    if v_latest_status = 'pending' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'pending');
    end if;
  else
    v_holder := coalesce(v_holder, v_buyer);
    if v_holder is distinct from v_profile then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_holder');
    end if;
  end if;

  if v_void is not null or v_order_status = 'refunded' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ticket_not_transferable');
  end if;

  select exists (
    select 1 from public.ticket_scans s
     where s.ticket_id = p_ticket_id and s.admitted
  ) into v_admitted;
  if v_admitted then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ticket_already_used');
  end if;

  v_cutoff := private.transfer_cutoff(v_event);
  if v_cutoff is null or v_cutoff <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_late');
  end if;

  v_contact := pg_catalog.lower(pg_catalog.btrim(coalesce(p_contact, '')));
  if v_contact = '' or pg_catalog.length(v_contact) > 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact');
  end if;

  if pg_catalog.strpos(v_contact, '@') > 1 then
    if v_contact !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact');
    end if;
    v_recipient_email := v_contact;
    if v_email is not null and v_recipient_email = v_email then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'own_contact');
    end if;
  else
    v_recipient_phone := private.transfer_phone9(v_contact);
    if v_recipient_phone is null then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'contact');
    end if;
    if v_phone9 is not null and v_recipient_phone = v_phone9 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'own_contact');
    end if;
  end if;

  select p.id into v_recipient_profile
    from public.profiles p
    left join auth.users u on u.id = p.user_id
   where (v_recipient_email is not null and pg_catalog.lower(coalesce(u.email, '')) = v_recipient_email)
      or (v_recipient_phone is not null and private.transfer_phone9(p.phone) = v_recipient_phone)
   limit 1;

  if v_recipient_profile = v_profile then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'own_contact');
  end if;

  v_name := private.transfer_first_name(null, v_recipient_email);
  v_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := private.transfer_hash(v_token);

  begin
    insert into public.ticket_transfers (
      ticket_id, sender_id, recipient_email, recipient_phone, recipient_name,
      recipient_profile_id, status, claim_token_hash, attempts, resends, expires_at
    ) values (
      p_ticket_id, v_profile, v_recipient_email, v_recipient_phone, v_name,
      v_recipient_profile, 'pending', v_hash, 0, 0, v_cutoff
    )
    returning id into v_id;
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'pending');
    when others then
      if sqlerrm in ('ticket_already_used', 'ticket_not_transferable') then
        return pg_catalog.jsonb_build_object('ok', false, 'error', sqlerrm);
      end if;
      raise;
  end;

  perform private.rotate_ticket_key(p_ticket_id);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'transfer_id', v_id,
    'token', v_token,
    'expires_at', v_cutoff,
    'recipient_name', v_name,
    'delivery', 'not_sent'
  );
end;
$fn$;

create or replace function private.transfer_by_token(p_token text)
returns public.ticket_transfers
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.ticket_transfers;
  v_hash text;
begin
  if p_token is null or pg_catalog.length(p_token) < 32 or pg_catalog.length(p_token) > 128 then
    return null;
  end if;
  v_hash := private.transfer_hash(p_token);
  select * into v_row
    from public.ticket_transfers
   where claim_token_hash = v_hash
   limit 1;
  if v_row.id is not null then
    perform private.expire_due_transfers(v_row.ticket_id);
    select * into v_row from public.ticket_transfers where id = v_row.id;
  end if;
  return v_row;
end;
$fn$;

create or replace function private.transfer_issue_code(p_id uuid, p_reveal boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_bytes bytea;
  v_n bigint;
  v_code text;
  v_reveal boolean;
begin
  v_bytes := extensions.gen_random_bytes(3);
  v_n := pg_catalog.get_byte(v_bytes, 0)::bigint * 65536
       + pg_catalog.get_byte(v_bytes, 1)::bigint * 256
       + pg_catalog.get_byte(v_bytes, 2)::bigint;
  v_code := pg_catalog.lpad((v_n % 1000000)::text, 6, '0');
  update public.ticket_transfers
     set code_hash = private.transfer_hash(v_code || claim_token_hash),
         code_sent_at = pg_catalog.now()
   where id = p_id;
  v_reveal := (
    p_reveal
    and coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '') = 'service_role'
  ) or (
    session_user in ('postgres', 'supabase_admin')
    and coalesce(pg_catalog.current_setting('myticket.return_transfer_code', true), '') = 'on'
  );
  if v_reveal then
    return v_code;
  end if;
  return null;
end;
$fn$;

create or replace function private.claim_transfer_lookup(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.ticket_transfers;
  v_title text;
  v_venue text;
  v_tier text;
  v_starts timestamptz;
  v_sender text;
begin
  v_row := private.transfer_by_token(p_token);
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select e.title, e.venue_name, e.starts_at,
         coalesce((select tt.name from public.ticket_tiers tt where tt.id = t.tier_id), 'General'),
         coalesce((select private.transfer_first_name(p.display_name, null)
                     from public.profiles p where p.id = v_row.sender_id), 'Someone')
    into v_title, v_venue, v_starts, v_tier, v_sender
    from public.tickets t
    left join public.events e on e.id = t.event_id
   where t.id = v_row.ticket_id;

  if v_row.status is distinct from 'pending' then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'state', 'used',
      'sender_name', v_sender,
      'recipient_name', coalesce(v_row.recipient_name, 'They'),
      'delivery', 'not_sent'
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'state', 'pending',
    'title', coalesce(v_title, 'Event'),
    'venue', coalesce(v_venue, ''),
    'tier', coalesce(v_tier, 'General'),
    'starts_at', v_starts,
    'expires_at', v_row.expires_at,
    'sender_name', v_sender,
    'recipient_name', v_row.recipient_name,
    'contact', coalesce(v_row.recipient_email, v_row.recipient_phone),
    'channel', case when v_row.recipient_email is not null then 'email' else 'phone' end,
    'delivery', 'not_sent'
  );
end;
$fn$;

create or replace function private.claim_transfer_start(p_token text, p_reveal boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.ticket_transfers;
  v_code text;
  v_lookup jsonb;
begin
  v_row := private.transfer_by_token(p_token);
  if v_row.id is null or v_row.status is distinct from 'pending' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable', 'delivery', 'not_sent');
  end if;
  if v_row.resends >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_resends', 'delivery', 'not_sent');
  end if;
  if v_row.code_sent_at is not null and v_row.code_sent_at > pg_catalog.now() - interval '60 seconds' then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'error', 'cooldown',
      'delivery', 'not_sent'
    );
  end if;

  if v_row.code_hash is not null then
    update public.ticket_transfers
       set resends = resends + 1
     where id = v_row.id;
  end if;

  v_code := private.transfer_issue_code(v_row.id, p_reveal);
  v_lookup := private.claim_transfer_lookup(p_token);
  if v_code is null then
    return v_lookup || pg_catalog.jsonb_build_object('ok', true, 'delivery', 'not_sent');
  end if;
  return v_lookup || pg_catalog.jsonb_build_object(
    'ok', true,
    'delivery', 'not_sent',
    'test_code', v_code
  );
end;
$fn$;

create or replace function private.claim_transfer_verify(
  p_token text,
  p_code text,
  p_holder_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.ticket_transfers;
  v_name text;
  v_hash text;
  v_profile uuid;
  v_email text;
  v_phone9 text;
  v_updated uuid;
  v_token text;
  v_attempts int;
begin
  if p_code is null or p_code !~ '^[0-9]{6}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'code');
  end if;
  v_name := pg_catalog.btrim(coalesce(p_holder_name, ''));
  if pg_catalog.length(v_name) < 1 or pg_catalog.length(v_name) > 80 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'name');
  end if;

  v_row := private.transfer_by_token(p_token);
  if v_row.id is null or v_row.status is distinct from 'pending' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;
  if v_row.attempts >= 5 or v_row.code_hash is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'locked');
  end if;

  v_hash := private.transfer_hash(p_code || v_row.claim_token_hash);
  if v_hash is distinct from v_row.code_hash then
    update public.ticket_transfers
       set attempts = attempts + 1
     where id = v_row.id
       and status = 'pending'
    returning attempts into v_attempts;
    if v_attempts >= 5 then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'locked');
    end if;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'wrong_code');
  end if;

  select a.profile_id, a.email, a.phone9 into v_profile, v_email, v_phone9
    from private.transfer_actor() a;

  if v_profile is not null and not (
    (v_email is not null and v_row.recipient_email is not null and v_row.recipient_email = v_email)
    or (v_phone9 is not null and private.transfer_phone9(v_row.recipient_phone) = v_phone9)
  ) then
    v_profile := null;
  end if;

  if v_profile is null then
    select p.id into v_profile
      from public.profiles p
      left join auth.users u on u.id = p.user_id
     where (v_row.recipient_email is not null and pg_catalog.lower(coalesce(u.email, '')) = v_row.recipient_email)
        or (v_row.recipient_phone is not null and private.transfer_phone9(p.phone) = private.transfer_phone9(v_row.recipient_phone))
     limit 1;
  end if;

  update public.ticket_transfers
     set status = 'claimed',
         claimed_at = pg_catalog.now(),
         recipient_name = v_name,
         recipient_profile_id = coalesce(v_profile, recipient_profile_id),
         code_hash = null
   where id = v_row.id
     and status = 'pending'
     and code_hash = v_hash
  returning id into v_updated;

  if v_updated is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  update public.tickets
     set holder_name = v_name
   where id = v_row.ticket_id;

  v_token := private.rotate_ticket_key(v_row.ticket_id);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'public_token', v_token,
    'holder_name', v_name,
    'delivery', 'not_sent'
  );
end;
$fn$;

create or replace function private.cancel_transfer(p_transfer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_sender uuid;
  v_status text;
  v_ticket uuid;
  v_token text;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;
  select a.profile_id into v_profile from private.transfer_actor() a;
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;

  select sender_id, status, ticket_id into v_sender, v_status, v_ticket
    from public.ticket_transfers
   where id = p_transfer_id
   for update;

  if v_ticket is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;
  perform private.expire_due_transfers(v_ticket);
  select sender_id, status, ticket_id into v_sender, v_status, v_ticket
    from public.ticket_transfers
   where id = p_transfer_id;

  if v_sender is distinct from v_profile then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_sender');
  end if;
  if v_status is distinct from 'pending' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  update public.ticket_transfers
     set status = 'cancelled',
         cancelled_at = pg_catalog.now(),
         code_hash = null
   where id = p_transfer_id
     and status = 'pending';

  v_token := private.rotate_ticket_key(v_ticket);
  return pg_catalog.jsonb_build_object(
    'ok', true,
    'public_token', v_token,
    'delivery', 'not_sent'
  );
end;
$fn$;

create or replace function private.ticket_transfer_for_reference(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_order uuid;
  v_ticket uuid;
  v_title text;
  v_tier text;
  v_starts timestamptz;
  v_cutoff timestamptz;
  v_pending uuid;
begin
  if auth.uid() is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;
  select a.profile_id into v_profile from private.transfer_actor() a;
  if v_profile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;

  v_order := private.order_id_for_reference(p_reference);
  if v_order is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select t.id into v_ticket
    from public.tickets t
   where t.order_id = v_order
     and t.voided_at is null
   order by t.seq nulls last, t.created_at
   limit 1;
  if v_ticket is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  if (private.transfer_ticket(v_ticket, 'x'))->>'error' = 'not_holder' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_holder');
  end if;

  perform private.expire_due_transfers(v_ticket);

  select e.title, e.starts_at, coalesce(tt.name, 'General'), private.transfer_cutoff(e.id)
    into v_title, v_starts, v_tier, v_cutoff
    from public.tickets t
    left join public.events e on e.id = t.event_id
    left join public.ticket_tiers tt on tt.id = t.tier_id
   where t.id = v_ticket;

  select id into v_pending
    from public.ticket_transfers
   where ticket_id = v_ticket and status = 'pending'
   limit 1;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'ticket_id', v_ticket,
    'title', coalesce(v_title, 'Event'),
    'tier', coalesce(v_tier, 'General'),
    'starts_at', v_starts,
    'expires_at', v_cutoff,
    'pending', v_pending is not null,
    'transfer_id', v_pending,
    'delivery', 'not_sent'
  );
end;
$fn$;

create or replace function private.my_ticket_transfers()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_email text;
  v_phone9 text;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;
  select a.profile_id, a.email, a.phone9 into v_profile, v_email, v_phone9
    from private.transfer_actor() a;
  if v_profile is null then
    return '[]'::jsonb;
  end if;

  perform private.expire_due_transfers(null);

  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'reference', coalesce(pay.reference, 'free_' || o.id::text),
      'title', e.title,
      'venue', coalesce(e.venue_name, ''),
      'starts_at', e.starts_at,
      'tier', coalesce(tt.name, 'General'),
      'status', tr.status,
      'recipient_name', tr.recipient_name,
      'sender_name', private.transfer_first_name(sender.display_name, null),
      'created_at', tr.created_at,
      'claimed_at', tr.claimed_at,
      'cancelled_at', tr.cancelled_at,
      'role', case when tr.sender_id = v_profile then 'sent' else 'received' end
    ) order by tr.created_at desc)
      from public.ticket_transfers tr
      join public.tickets t on t.id = tr.ticket_id
      join public.orders o on o.id = t.order_id
      join public.events e on e.id = t.event_id
      left join public.ticket_tiers tt on tt.id = t.tier_id
      left join public.profiles sender on sender.id = tr.sender_id
      left join lateral (
        select p.reference
          from public.payments p
         where p.order_id = o.id and p.status = 'verified'
         order by p.verified_at desc nulls last
         limit 1
      ) pay on true
     where tr.status in ('pending', 'claimed', 'expired', 'cancelled')
       and (
         tr.sender_id = v_profile
         or tr.recipient_profile_id = v_profile
         or (v_email is not null and tr.recipient_email = v_email)
         or (v_phone9 is not null and private.transfer_phone9(tr.recipient_phone) = v_phone9)
       )
  ), '[]'::jsonb);
end;
$fn$;

create or replace function private.seal_rotated_ticket(
  p_token text,
  p_public_key text,
  p_private_ciphertext text,
  p_key_id text,
  p_backup_ciphertext text,
  p_backup_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_pending boolean;
  v_role text;
begin
  -- current_user inside this definer is the owner, so the caller is the jwt role.
  -- A direct postgres session with no jwt (tests, cron via service_role) is the other door.
  v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''), '');
  if v_role is distinct from 'service_role'
     and not (v_role = '' and session_user in ('postgres', 'supabase_admin')) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_token is null or pg_catalog.length(p_public_key) < 16
     or pg_catalog.length(p_private_ciphertext) < 16
     or pg_catalog.length(p_key_id) < 1
     or p_key_id in ('rotated-pending', 'transfer-held')
     or pg_catalog.length(p_backup_ciphertext) < 8
     or pg_catalog.length(p_backup_hash) < 8 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'key');
  end if;

  select t.id into v_id
    from public.tickets t
    join public.ticket_secrets s on s.ticket_id = t.id
   where t.public_token = p_token
     and s.key_id = 'rotated-pending'
   for update of t;

  if v_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select exists (
    select 1 from public.ticket_transfers tr
     where tr.ticket_id = v_id and tr.status = 'pending'
  ) into v_pending;
  if v_pending then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'pending');
  end if;

  update public.tickets
     set public_key = p_public_key,
         backup_code_hash = p_backup_hash
   where id = v_id;
  update public.ticket_secrets
     set private_key_ciphertext = p_private_ciphertext,
         backup_ciphertext = p_backup_ciphertext,
         key_id = p_key_id
   where ticket_id = v_id
     and key_id = 'rotated-pending';

  return pg_catalog.jsonb_build_object('ok', true, 'delivery', 'not_sent');
end;
$fn$;

create or replace function private.pass_for_token(p_token text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_ticket uuid;
  v_pending boolean;
  v_body jsonb;
begin
  select id into v_ticket from public.tickets where public_token = p_token;
  if v_ticket is not null then
    perform private.expire_due_transfers(v_ticket);
  end if;

  select exists (
    select 1 from public.ticket_transfers tr
     where tr.ticket_id = v_ticket and tr.status = 'pending'
  ) into v_pending;
  if v_pending then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'transfer_pending');
  end if;

  select pg_catalog.jsonb_build_object(
    'ok', true,
    'reference', coalesce(payment.reference, 'free_' || o.id::text),
    'title', e.title,
    'venue', e.venue_name,
    'starts_at', e.starts_at,
    'ends_at', e.ends_at,
    'fixed_qr', ticket.fixed_qr,
    'slug', e.slug,
    'tier_name', tier.name,
    'seq', ticket.seq,
    'public_token', ticket.public_token,
    'holder_name', ticket.holder_name,
    'public_key', ticket.public_key,
    'private_ciphertext', secret.private_key_ciphertext,
    'backup_ciphertext', secret.backup_ciphertext,
    'key_id', secret.key_id,
    'revocation', ticket.revocation
  )
    into v_body
    from public.tickets as ticket
    join public.ticket_secrets as secret on secret.ticket_id = ticket.id
    join public.orders as o on o.id = ticket.order_id
    join public.events as e on e.id = o.event_id
    left join public.ticket_tiers as tier on tier.id = ticket.tier_id
    left join lateral (
      select reference from public.payments
       where order_id = o.id and status = 'verified'
       limit 1
    ) as payment on true
   where ticket.public_token = p_token
     and ticket.voided_at is null
     and o.status in ('paid', 'partly_refunded')
   limit 1;

  return v_body;
end;
$fn$;

create or replace function private.list_issued_tickets(p_order_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_ticket uuid;
begin
  for v_ticket in
    select id from public.tickets where order_id = p_order_id
  loop
    perform private.expire_due_transfers(v_ticket);
  end loop;

  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'seq', ticket.seq,
      'public_token', ticket.public_token,
      'holder_name', ticket.holder_name,
      'public_key', ticket.public_key,
      'private_ciphertext', case when pending.ticket_id is not null then '' else secret.private_key_ciphertext end,
      'backup_ciphertext', case when pending.ticket_id is not null then '' else secret.backup_ciphertext end,
      'key_id', case when pending.ticket_id is not null then 'transfer-held' else secret.key_id end,
      'revocation', ticket.revocation,
      'fixed_qr', ticket.fixed_qr
    ) order by ticket.seq)
    from public.tickets as ticket
    join public.ticket_secrets as secret on secret.ticket_id = ticket.id
    left join lateral (
      select tr.ticket_id
        from public.ticket_transfers tr
       where tr.ticket_id = ticket.id
         and tr.status = 'pending'
       limit 1
    ) pending on true
    where ticket.order_id = p_order_id and ticket.seq is not null
  ), '[]'::jsonb);
end;
$fn$;

create or replace function public.transfer_ticket(p_ticket_id uuid, p_contact text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.transfer_ticket(p_ticket_id, p_contact);
$$;

create or replace function public.claim_transfer_start(p_token text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.claim_transfer_start(p_token, false);
$$;

create or replace function public.claim_transfer_start(p_token text, p_reveal boolean)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.claim_transfer_start(p_token, coalesce(p_reveal, false));
$$;

create or replace function public.claim_transfer_verify(p_token text, p_code text, p_holder_name text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.claim_transfer_verify(p_token, p_code, p_holder_name);
$$;

create or replace function public.claim_transfer_lookup(p_token text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.claim_transfer_lookup(p_token);
$$;

create or replace function public.cancel_transfer(p_transfer_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.cancel_transfer(p_transfer_id);
$$;

create or replace function public.ticket_transfer_for_reference(p_reference text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.ticket_transfer_for_reference(p_reference);
$$;

create or replace function public.my_ticket_transfers()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.my_ticket_transfers();
$$;

create or replace function public.expire_due_ticket_transfers()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('ok', true, 'expired', private.expire_due_transfers(null), 'delivery', 'not_sent');
$$;

create or replace function public.seal_rotated_ticket(
  p_token text,
  p_public_key text,
  p_private_ciphertext text,
  p_key_id text,
  p_backup_ciphertext text,
  p_backup_hash text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.seal_rotated_ticket(
    p_token, p_public_key, p_private_ciphertext, p_key_id, p_backup_ciphertext, p_backup_hash
  );
$$;

create or replace function public.ticket_transfer_readable(p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_profile uuid;
  v_email text;
  v_phone9 text;
begin
  if auth.uid() is null then
    return false;
  end if;
  if public.is_platform_admin() then
    return true;
  end if;
  select a.profile_id, a.email, a.phone9 into v_profile, v_email, v_phone9
    from private.transfer_actor() a;
  return exists (
    select 1
      from public.ticket_transfers tr
     where tr.id = p_id
       and (
         tr.sender_id = v_profile
         or tr.recipient_profile_id = v_profile
         or (v_email is not null and tr.recipient_email = v_email)
         or (v_phone9 is not null and private.transfer_phone9(tr.recipient_phone) = v_phone9)
       )
  );
end;
$fn$;

revoke all on function private.transfer_hash(text) from public, anon, authenticated;
revoke all on function private.transfer_actor() from public, anon, authenticated;
revoke all on function private.transfer_phone9(text) from public, anon, authenticated;
revoke all on function private.transfer_cutoff(uuid) from public, anon, authenticated;
revoke all on function private.rotate_ticket_key(uuid) from public, anon, authenticated;
revoke all on function private.expire_due_transfers(uuid) from public, anon, authenticated;
revoke all on function private.transfer_first_name(text, text) from public, anon, authenticated;
revoke all on function private.transfer_ticket(uuid, text) from public, anon, authenticated;
revoke all on function private.transfer_by_token(text) from public, anon, authenticated;
revoke all on function private.transfer_issue_code(uuid, boolean) from public, anon, authenticated;
revoke all on function private.claim_transfer_lookup(text) from public, anon, authenticated;
revoke all on function private.claim_transfer_start(text, boolean) from public, anon, authenticated;
revoke all on function private.claim_transfer_verify(text, text, text) from public, anon, authenticated;
revoke all on function private.cancel_transfer(uuid) from public, anon, authenticated;
revoke all on function private.ticket_transfer_for_reference(text) from public, anon, authenticated;
revoke all on function private.my_ticket_transfers() from public, anon, authenticated;
revoke all on function private.seal_rotated_ticket(text, text, text, text, text, text) from public, anon, authenticated;

revoke all on function public.transfer_ticket(uuid, text) from public, anon;
revoke all on function public.cancel_transfer(uuid) from public, anon;
revoke all on function public.ticket_transfer_for_reference(text) from public, anon;
revoke all on function public.my_ticket_transfers() from public, anon;
revoke all on function public.expire_due_ticket_transfers() from public, anon, authenticated;
revoke all on function public.seal_rotated_ticket(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.claim_transfer_start(text) from public;
revoke all on function public.claim_transfer_start(text, boolean) from public;
revoke all on function public.claim_transfer_verify(text, text, text) from public;
revoke all on function public.claim_transfer_lookup(text) from public;
revoke all on function public.ticket_transfer_readable(uuid) from public, anon;

grant execute on function public.transfer_ticket(uuid, text) to authenticated;
grant execute on function public.cancel_transfer(uuid) to authenticated;
grant execute on function public.ticket_transfer_for_reference(text) to authenticated;
grant execute on function public.my_ticket_transfers() to authenticated;
grant execute on function public.claim_transfer_start(text) to anon, authenticated;
grant execute on function public.claim_transfer_start(text, boolean) to anon, authenticated, service_role;
grant execute on function public.claim_transfer_verify(text, text, text) to anon, authenticated;
grant execute on function public.claim_transfer_lookup(text) to anon, authenticated;
grant execute on function public.ticket_transfer_readable(uuid) to authenticated;
grant execute on function public.expire_due_ticket_transfers() to service_role;
grant execute on function public.seal_rotated_ticket(text, text, text, text, text, text) to service_role;
grant execute on function private.expire_due_transfers(uuid) to service_role;
grant execute on function private.seal_rotated_ticket(text, text, text, text, text, text) to service_role;

drop policy if exists "ticket_transfers_select" on public.ticket_transfers;
drop policy if exists ticket_transfers_select on public.ticket_transfers;
create policy ticket_transfers_select on public.ticket_transfers
  for select to authenticated
  using (public.ticket_transfer_readable(id));

revoke insert, update, delete on public.ticket_transfers from public, anon, authenticated;
grant select on public.ticket_transfers to authenticated;
