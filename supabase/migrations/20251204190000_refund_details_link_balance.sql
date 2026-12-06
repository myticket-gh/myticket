-- 015b: a single-use refund-details link, and a once-a-day Paystack balance check.
-- New migration only. Approval records a state and does not send money.
-- A low balance sets payout_balance_holds, never payout_release_controls.paused.

create table public.refund_detail_links (
  id uuid primary key default gen_random_uuid(),
  refund_id uuid not null references public.refunds (id),
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz,
  attempts int not null default 0 check (attempts >= 0 and attempts <= 5),
  created_at timestamptz not null default pg_catalog.now()
);

create unique index refund_detail_links_one_live
  on public.refund_detail_links (refund_id)
  where consumed_at is null and revoked_at is null;

create table public.refund_detail_submissions (
  id uuid primary key default gen_random_uuid(),
  refund_id uuid not null references public.refunds (id),
  link_id uuid not null unique references public.refund_detail_links (id),
  network text not null check (network in ('mtn', 'telecel', 'at')),
  phone text not null,
  account_name text not null,
  order_name text not null,
  name_matches boolean not null,
  amount_pesewas int not null check (amount_pesewas >= 0),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  created_at timestamptz not null default pg_catalog.now()
);

create table public.paystack_balance_claims (
  accra_day date primary key,
  attempts int not null default 0,
  in_flight_until timestamptz,
  settled boolean not null default false,
  last_error text
);

create table public.paystack_balance_checks (
  id uuid primary key default gen_random_uuid(),
  accra_day date not null,
  balance_pesewas int,
  held_pesewas int not null,
  open_refund_pesewas int not null,
  ok boolean not null,
  low boolean not null,
  checked_at timestamptz not null default pg_catalog.now()
);

create table public.payout_balance_holds (
  id int primary key check (id = 1),
  active boolean not null default false,
  reason text,
  set_at timestamptz,
  cleared_at timestamptz,
  clear_reason text
);

insert into public.payout_balance_holds (id, active) values (1, false);

alter table public.refund_detail_links enable row level security;
alter table public.refund_detail_submissions enable row level security;
alter table public.paystack_balance_claims enable row level security;
alter table public.paystack_balance_checks enable row level security;
alter table public.payout_balance_holds enable row level security;

revoke all on table public.refund_detail_links from public, anon, authenticated, service_role;
revoke all on table public.refund_detail_submissions from public, anon, authenticated, service_role;
revoke all on table public.paystack_balance_claims from public, anon, authenticated, service_role;
revoke all on table public.paystack_balance_checks from public, anon, authenticated, service_role;
revoke all on table public.payout_balance_holds from public, anon, authenticated, service_role;

create or replace function public.admin_queue_refund_details_link(p_refund_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_refund public.refunds%rowtype;
  v_ticket int;
  v_email text;
  v_phone text;
  v_name text;
  v_title text;
  v_live uuid;
  v_link uuid;
  v_raw bytea;
  v_token text;
  v_text text;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;

  select * into v_refund from public.refunds where id = p_refund_id for update;
  if v_refund.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_refund.status is distinct from 'needs_attention'
     or v_refund.provider_status is null
     or v_refund.provider_status not in ('failed', 'needs-attention') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_eligible');
  end if;

  select o.ticket_pesewas, o.buyer_email, o.buyer_phone, o.buyer_name, e.title
    into v_ticket, v_email, v_phone, v_name, v_title
  from public.orders o
  join public.events e on e.id = o.event_id
  where o.id = v_refund.order_id;

  if v_refund.includes_fees then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'fees_not_refunded');
  end if;
  if v_refund.amount_pesewas is null
     or v_refund.amount_pesewas <= 0
     or v_ticket is null
     or v_refund.amount_pesewas > v_ticket then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'over_cap');
  end if;

  select l.id into v_live
  from public.refund_detail_links l
  where l.refund_id = v_refund.id
    and l.consumed_at is null
    and l.revoked_at is null
    and l.expires_at > pg_catalog.now();
  if v_live is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.refund_detail_links
  set revoked_at = pg_catalog.now()
  where refund_id = v_refund.id
    and consumed_at is null
    and revoked_at is null;

  v_raw := extensions.gen_random_bytes(16);
  v_token := pg_catalog.encode(v_raw, 'hex');
  v_text :=
    'Use this one-time link within 7 days to send a new Mobile Money number for your ticket-price refund. Fees are not refunded. '
    || 'https://myticket.gh/refund-details/' || v_token;

  begin
    insert into public.refund_detail_links (refund_id, token_hash, expires_at)
    values (v_refund.id, extensions.digest(v_raw, 'sha256'), pg_catalog.now() + interval '7 days')
    returning id into v_link;

    insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
    values (
      'email',
      'refund_details_link',
      pg_catalog.jsonb_build_object(
        'to', coalesce(v_email, ''),
        'subject', 'Send a new Mobile Money number',
        'text', v_text,
        'order_id', v_refund.order_id
      ),
      'refund-details-link:' || v_link::text
    );

    if v_phone is not null and pg_catalog.btrim(v_phone) <> '' then
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'whatsapp',
        'refund_details_whatsapp',
        pg_catalog.jsonb_build_object(
          'to', v_phone,
          'text', v_text,
          'order_id', v_refund.order_id
        ),
        'refund-details-whatsapp:' || v_link::text
      );
    end if;
  exception
    when unique_violation then
      return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end;

  perform private.audit_log_insert_svc(
    v_actor, 'user', 'refund_details.link_queued', 'refund',
    pg_catalog.jsonb_build_object(
      'refund_id', v_refund.id,
      'event_title', v_title,
      'buyer_name', v_name,
      'reason', pg_catalog.btrim(p_reason)
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end;
$fn$;

create or replace function public.preview_refund_details(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_raw bytea;
  v_link public.refund_detail_links%rowtype;
  v_refund public.refunds%rowtype;
  v_ticket int;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  begin
    v_raw := pg_catalog.decode(p_token, 'hex');
  exception
    when invalid_text_representation then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end;

  select * into v_link
  from public.refund_detail_links
  where token_hash = extensions.digest(v_raw, 'sha256');
  if v_link.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_link.consumed_at is not null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'used');
  end if;
  if v_link.revoked_at is not null or v_link.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_link.attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'locked');
  end if;

  select * into v_refund from public.refunds where id = v_link.refund_id;
  select o.ticket_pesewas into v_ticket from public.orders o where o.id = v_refund.order_id;
  if v_refund.status is distinct from 'needs_attention'
     or v_refund.provider_status is null
     or v_refund.provider_status not in ('failed', 'needs-attention')
     or v_refund.includes_fees
     or v_refund.amount_pesewas is null
     or v_ticket is null
     or v_refund.amount_pesewas > v_ticket then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'amount_pesewas', v_refund.amount_pesewas);
end;
$fn$;

create or replace function public.submit_refund_details(
  p_token text, p_network text, p_phone text, p_account_name text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_raw bytea;
  v_link_id uuid;
  v_refund_id uuid;
  v_link public.refund_detail_links%rowtype;
  v_refund public.refunds%rowtype;
  v_ticket int;
  v_buyer text;
  v_network text;
  v_digits text;
  v_entered text;
  v_order text;
  v_match boolean;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  begin
    v_raw := pg_catalog.decode(p_token, 'hex');
  exception
    when invalid_text_representation then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end;

  select l.id, l.refund_id into v_link_id, v_refund_id
  from public.refund_detail_links l
  where l.token_hash = extensions.digest(v_raw, 'sha256');
  if v_link_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select * into v_refund from public.refunds where id = v_refund_id for update;
  select * into v_link from public.refund_detail_links where id = v_link_id for update;

  if v_link.consumed_at is not null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'used');
  end if;
  if v_link.revoked_at is not null or v_link.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_link.attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'locked');
  end if;

  select o.ticket_pesewas, o.buyer_name into v_ticket, v_buyer
  from public.orders o where o.id = v_refund.order_id;

  if v_refund.status is distinct from 'needs_attention'
     or v_refund.provider_status is null
     or v_refund.provider_status not in ('failed', 'needs-attention') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;
  if v_refund.includes_fees then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'fees_not_refunded');
  end if;
  if v_refund.amount_pesewas is null
     or v_refund.amount_pesewas <= 0
     or v_ticket is null
     or v_refund.amount_pesewas > v_ticket then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'over_cap');
  end if;

  v_network := pg_catalog.lower(pg_catalog.btrim(coalesce(p_network, '')));
  v_digits := pg_catalog.regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if v_digits ~ '^0[0-9]{9}$' then
    v_digits := '233' || pg_catalog.substring(v_digits, 2);
  end if;
  v_entered := pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_account_name, '')), '\s+', ' ', 'g'));
  v_order := pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(v_buyer, '')), '\s+', ' ', 'g'));

  if v_network not in ('mtn', 'telecel', 'at')
     or v_digits !~ '^233[0-9]{9}$'
     or v_entered = ''
     or pg_catalog.length(v_entered) > 80 then
    update public.refund_detail_links
    set attempts = attempts + 1
    where id = v_link.id;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_details');
  end if;

  v_match := v_entered = v_order;
  insert into public.refund_detail_submissions (
    refund_id, link_id, network, phone, account_name, order_name, name_matches, amount_pesewas
  ) values (
    v_refund.id,
    v_link.id,
    v_network,
    v_digits,
    pg_catalog.regexp_replace(pg_catalog.btrim(p_account_name), '\s+', ' ', 'g'),
    coalesce(v_buyer, ''),
    v_match,
    v_refund.amount_pesewas
  );
  update public.refund_detail_links
  set consumed_at = pg_catalog.now(), attempts = attempts + 1
  where id = v_link.id;

  return pg_catalog.jsonb_build_object('ok', true, 'name_matches', v_match);
end;
$fn$;

create or replace function public.admin_refund_attention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'refunds', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'refund_id', r.id,
        'event_title', e.title,
        'buyer_name', o.buyer_name,
        'amount_pesewas', r.amount_pesewas,
        'link', case
          when exists (
            select 1 from public.refund_detail_links l
            where l.refund_id = r.id and l.consumed_at is null and l.revoked_at is null and l.expires_at > pg_catalog.now()
          ) then 'live'
          when exists (select 1 from public.refund_detail_links l where l.refund_id = r.id and l.consumed_at is not null) then 'used'
          else 'none'
        end
      ) order by r.created_at desc)
      from public.refunds r
      join public.orders o on o.id = r.order_id
      join public.events e on e.id = o.event_id
      where r.status = 'needs_attention'
        and r.provider_status in ('failed', 'needs-attention')
    ), '[]'::jsonb),
    'submissions', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'submission_id', s.id,
        'network', s.network,
        'phone_masked', '•••' || pg_catalog.right(s.phone, 4),
        'account_name', s.account_name,
        'order_name', s.order_name,
        'name_matches', s.name_matches,
        'amount_pesewas', s.amount_pesewas,
        'status', s.status
      ) order by s.created_at desc)
      from public.refund_detail_submissions s
      where s.status = 'submitted'
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function public.admin_decide_refund_details(
  p_submission_id uuid, p_decision text, p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_row public.refund_detail_submissions%rowtype;
  v_decision text;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  v_decision := pg_catalog.lower(pg_catalog.btrim(coalesce(p_decision, '')));
  if v_decision not in ('approve', 'reject') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_decision');
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;

  select * into v_row from public.refund_detail_submissions where id = p_submission_id for update;
  if v_row.id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.status <> 'submitted' then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.refund_detail_submissions
  set status = case when v_decision = 'approve' then 'approved' else 'rejected' end
  where id = v_row.id;

  perform private.audit_log_insert_svc(
    v_actor,
    'user',
    case when v_decision = 'approve' then 'refund_details.approved' else 'refund_details.rejected' end,
    'refund_detail_submission',
    pg_catalog.jsonb_build_object(
      'submission_id', v_row.id,
      'refund_id', v_row.refund_id,
      'reason', pg_catalog.btrim(p_reason),
      'name_matches', v_row.name_matches
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end;
$fn$;

create or replace function public.claim_daily_paystack_balance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_day date;
  v_row public.paystack_balance_claims%rowtype;
begin
  v_day := (pg_catalog.now() at time zone 'Africa/Accra')::date;
  insert into public.paystack_balance_claims (accra_day)
  values (v_day)
  on conflict (accra_day) do nothing;

  select * into v_row from public.paystack_balance_claims where accra_day = v_day for update;
  if v_row.settled then
    return pg_catalog.jsonb_build_object('ok', true, 'claimed', false, 'reason', 'settled');
  end if;
  if v_row.in_flight_until is not null and v_row.in_flight_until > pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', true, 'claimed', false, 'reason', 'in_flight');
  end if;
  if v_row.attempts >= 3 then
    update public.paystack_balance_claims
    set settled = true, in_flight_until = null
    where accra_day = v_day;
    return pg_catalog.jsonb_build_object('ok', true, 'claimed', false, 'reason', 'capped');
  end if;

  update public.paystack_balance_claims
  set attempts = attempts + 1,
      in_flight_until = pg_catalog.now() + interval '2 minutes'
  where accra_day = v_day;

  return pg_catalog.jsonb_build_object('ok', true, 'claimed', true);
end;
$fn$;

create or replace function public.finish_daily_paystack_balance(
  p_ok boolean, p_balance_pesewas int, p_error text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_day date;
  v_row public.paystack_balance_claims%rowtype;
  v_held int;
  v_open int;
  v_known boolean;
  v_low boolean;
  v_email text;
begin
  v_day := (pg_catalog.now() at time zone 'Africa/Accra')::date;
  select * into v_row from public.paystack_balance_claims where accra_day = v_day for update;
  if v_row.accra_day is null
     or v_row.settled
     or v_row.in_flight_until is null
     or v_row.in_flight_until <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_claimed');
  end if;

  select coalesce(sum(e.credit_pesewas - e.debit_pesewas), 0)::int into v_held
  from public.ledger_entries e
  join public.ledger_accounts a on a.id = e.account_id
  where a.kind = 'organizer_held';

  select coalesce(sum(r.amount_pesewas), 0)::int into v_open
  from public.refunds r
  where r.status not in ('sent', 'succeeded', 'cancelled');

  v_known := coalesce(p_ok, false) and p_balance_pesewas is not null and p_balance_pesewas >= 0;
  v_low := v_known and p_balance_pesewas < v_held + v_open;

  insert into public.paystack_balance_checks (
    accra_day, balance_pesewas, held_pesewas, open_refund_pesewas, ok, low
  ) values (
    v_day,
    case when v_known then p_balance_pesewas else null end,
    v_held,
    v_open,
    v_known,
    v_low
  );

  if v_known then
    update public.paystack_balance_claims
    set settled = true, in_flight_until = null, last_error = null
    where accra_day = v_day;
  else
    update public.paystack_balance_claims
    set in_flight_until = null, last_error = left(coalesce(p_error, 'unknown'), 80)
    where accra_day = v_day;
  end if;

  if v_low then
    update public.payout_balance_holds
    set active = true,
        reason = 'paystack_balance_below_held_and_refunds',
        set_at = pg_catalog.now()
    where id = 1 and active = false;

    select u.email into v_email
    from public.profiles p
    join auth.users u on u.id = p.user_id
    where p.is_platform_owner
    limit 1;

    begin
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'email',
        'paystack_balance_low',
        pg_catalog.jsonb_build_object(
          'to', coalesce(v_email, ''),
          'subject', 'Paystack balance is below money held',
          'text', pg_catalog.format(
            'Paystack balance %s pesewas. Held for organisers %s pesewas. Open refunds %s pesewas. Nothing was paused on the owner switch.',
            p_balance_pesewas, v_held, v_open
          )
        ),
        'paystack-balance-low:' || v_day::text
      );
    exception
      when unique_violation then
        null;
    end;
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'low', v_low, 'known', v_known);
end;
$fn$;

create or replace function public.admin_paystack_balance_view()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_latest public.paystack_balance_checks%rowtype;
  v_good public.paystack_balance_checks%rowtype;
  v_stale boolean;
  v_state text;
  v_hold boolean;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;

  select * into v_latest
  from public.paystack_balance_checks
  order by checked_at desc, ok desc
  limit 1;
  select * into v_good
  from public.paystack_balance_checks
  where ok
  order by checked_at desc
  limit 1;

  -- The latest check wins. A failed check is unknown, never low and never fine.
  -- Stale means the last good check is missing or older than 26 hours.
  v_stale := v_good.id is null or v_good.checked_at < pg_catalog.now() - interval '26 hours';
  v_hold := coalesce((select h.active from public.payout_balance_holds h where h.id = 1), false);

  if v_latest.id is null then
    v_state := 'none';
  elsif not v_latest.ok then
    v_state := 'unknown';
  elsif v_latest.checked_at < pg_catalog.now() - interval '26 hours' then
    v_state := 'stale';
  elsif v_latest.low then
    v_state := 'low';
  else
    v_state := 'ok';
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'state', v_state,
    'stale', v_stale,
    'hold_active', v_hold,
    'balance_pesewas', case when v_latest.ok then v_latest.balance_pesewas else null end,
    'held_pesewas', v_latest.held_pesewas,
    'open_refund_pesewas', v_latest.open_refund_pesewas,
    'low', case when v_latest.ok then v_latest.low else false end
  );
end;
$fn$;

create or replace function public.admin_clear_paystack_balance_hold(p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_gate jsonb;
  v_actor uuid;
  v_active boolean;
begin
  v_gate := private.owner_payout_actor();
  if (v_gate ->> 'ok') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_gate ->> 'error');
  end if;
  if p_reason is null or pg_catalog.btrim(p_reason) = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  v_actor := (v_gate ->> 'actor_id')::uuid;

  select h.active into v_active from public.payout_balance_holds h where h.id = 1 for update;
  if not coalesce(v_active, false) then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.payout_balance_holds
  set active = false,
      cleared_at = pg_catalog.now(),
      clear_reason = pg_catalog.btrim(p_reason)
  where id = 1;

  perform private.audit_log_insert_svc(
    v_actor, 'user', 'payout.balance_hold_cleared', 'payout_balance_holds',
    pg_catalog.jsonb_build_object('reason', pg_catalog.btrim(p_reason))
  );

  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end;
$fn$;

create or replace function public.claim_scheduled_transfers()
returns table (
  id uuid,
  reference text,
  amount_pesewas int,
  recipient_code text,
  organizer_id uuid,
  payout_id uuid,
  attempt_no int,
  recipient_kind text
)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('myticket-payout-send')::bigint);
  perform 1
  from public.payout_release_controls c
  where c.id = 1
  for update;
  perform 1
  from public.payout_balance_holds h
  where h.id = 1
  for share;

  return query
  with picked as (
    select t.id
    from public.payout_transfers t
    left join public.payouts p on p.id = t.payout_id
    where t.status = 'scheduled'
      and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
      and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
      and not coalesce((select h.active from public.payout_balance_holds h where h.id = 1), false)
      and not exists (
        select 1 from public.payout_freezes f
        where f.lifted_at is null
          and f.organizer_id = t.organizer_id
          and (f.event_id is null or f.event_id = p.event_id)
      )
    order by t.created_at
    for update of t
  )
  update public.payout_transfers u
  set status = 'sending', sending_since = pg_catalog.now()
  from picked
  where u.id = picked.id
    and u.status = 'scheduled'
    and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
    and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
    and not coalesce((select h.active from public.payout_balance_holds h where h.id = 1), false)
    and not exists (
      select 1
      from public.payout_freezes f
      left join public.payouts p on p.id = u.payout_id
      where f.lifted_at is null
        and f.organizer_id = u.organizer_id
        and (f.event_id is null or f.event_id = p.event_id)
    )
  returning u.id, u.reference, u.amount_pesewas, u.recipient_code, u.organizer_id, u.payout_id, u.attempt_no, u.recipient_kind;
end;
$fn$;

create or replace function public.claim_transfer_chunk(p_reference text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  perform 1
  from public.payout_release_controls c
  where c.id = 1
  for update;
  perform 1
  from public.payout_balance_holds h
  where h.id = 1
  for share;

  update public.payout_transfers t
  set status = 'sending', sending_since = pg_catalog.now()
  where t.reference = p_reference
    and t.status = 'scheduled'
    and coalesce((select c.release_enabled from public.payout_release_controls c where c.id = 1), false)
    and not coalesce((select c.paused from public.payout_release_controls c where c.id = 1), true)
    and not coalesce((select h.active from public.payout_balance_holds h where h.id = 1), false)
    and not exists (
      select 1
      from public.payout_freezes f
      left join public.payouts p on p.id = t.payout_id
      where f.lifted_at is null
        and f.organizer_id = t.organizer_id
        and (f.event_id is null or f.event_id = p.event_id)
    )
  returning t.id into v_id;
  return v_id is not null;
end;
$fn$;

create or replace function public.decide_transfer_approval(
  p_reference text, p_amount int, p_recipient text, p_organizer_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
  v_controls public.payout_release_controls%rowtype;
  v_event uuid;
  v_paused boolean;
  v_enabled boolean;
  v_frozen boolean;
  v_balance_hold boolean;
begin
  select * into v_controls
  from public.payout_release_controls
  where id = 1
  for share;
  v_paused := coalesce(v_controls.paused, true);
  v_enabled := coalesce(v_controls.release_enabled, false);

  select h.active into v_balance_hold
  from public.payout_balance_holds h
  where h.id = 1
  for share;
  v_balance_hold := coalesce(v_balance_hold, false);

  select * into v_row
  from public.payout_transfers
  where reference = p_reference
  for update;

  if v_row.id is null
     or v_row.status not in ('scheduled', 'sending')
     or v_row.amount_pesewas is distinct from p_amount
     or v_row.recipient_code is distinct from p_recipient then
    begin
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'email',
        'transfer_approval_rejected',
        pg_catalog.jsonb_build_object(
          'subject', 'Transfer approval rejected',
          'text', 'A transfer approval did not match a payout. Nothing was paid.',
          'reference', p_reference
        ),
        'transfer-approval-rejected:' || p_reference
      );
    exception
      when unique_violation then
        null;
    end;
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rejected', 'status', 400);
  end if;

  select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
  v_frozen := exists (
    select 1 from public.payout_freezes f
    where f.lifted_at is null
      and f.organizer_id = v_row.organizer_id
      and (f.event_id is null or f.event_id = v_event)
  );
  if v_row.status = 'scheduled' and (v_paused or not v_enabled or v_frozen or v_balance_hold) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', case
        when v_paused then 'payouts_paused'
        when not v_enabled then 'release_switch_off'
        when v_frozen then 'payouts_frozen'
        else 'balance_hold'
      end,
      'status', 400
    );
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.transfer_approved', p_reference,
    pg_catalog.jsonb_build_object(
      'reference', p_reference,
      'amount_pesewas', p_amount,
      'organizer_id', v_row.organizer_id
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'reason', 'approved', 'status', 200);
end;
$fn$;

create or replace function private.claim_whatsapp_outbox(p_limit int, p_owner text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_limit int := least(greatest(coalesce(p_limit, 20), 0), 20);
begin
  if p_owner is null or length(p_owner) < 8 then
    return '[]'::jsonb;
  end if;

  with picked as (
    select id
      from public.outbox_messages
     where channel = 'whatsapp'
       and status = 'pending'
       and (next_try_at is null or next_try_at <= pg_catalog.now())
       and coalesce(template_id, '') not like 'event_cancelled%'
       and coalesce(template_id, '') not like 'refund_details%'
     order by created_at
     limit v_limit
       for update skip locked
  ),
  updated as (
    update public.outbox_messages as message
       set status = 'leased',
           lease_owner = p_owner,
           lease_expires_at = pg_catalog.now() + interval '60 seconds'
      from picked
     where message.id = picked.id
    returning message.id, message.payload, message.template_id
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', updated.id,
    'payload', updated.payload,
    'template_id', updated.template_id
  )), '[]'::jsonb)
    into v_rows
  from updated;

  return coalesce(v_rows, '[]'::jsonb);
end;
$$;

revoke all on function public.admin_queue_refund_details_link(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.preview_refund_details(text) from public, anon, authenticated, service_role;
revoke all on function public.submit_refund_details(text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_refund_attention() from public, anon, authenticated, service_role;
revoke all on function public.admin_decide_refund_details(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.claim_daily_paystack_balance() from public, anon, authenticated, service_role;
revoke all on function public.finish_daily_paystack_balance(boolean, int, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_paystack_balance_view() from public, anon, authenticated, service_role;
revoke all on function public.admin_clear_paystack_balance_hold(text) from public, anon, authenticated, service_role;
revoke all on function public.claim_scheduled_transfers() from public, anon, authenticated;
revoke all on function public.claim_transfer_chunk(text) from public, anon, authenticated;

grant execute on function public.admin_queue_refund_details_link(uuid, text) to authenticated;
grant execute on function public.preview_refund_details(text) to anon, authenticated;
grant execute on function public.submit_refund_details(text, text, text, text) to anon, authenticated;
grant execute on function public.admin_refund_attention() to authenticated;
grant execute on function public.admin_decide_refund_details(uuid, text, text) to authenticated;
grant execute on function public.claim_daily_paystack_balance() to service_role;
grant execute on function public.finish_daily_paystack_balance(boolean, int, text) to service_role;
grant execute on function public.admin_paystack_balance_view() to authenticated;
grant execute on function public.admin_clear_paystack_balance_hold(text) to authenticated;
grant execute on function public.claim_scheduled_transfers() to service_role;
grant execute on function public.claim_transfer_chunk(text) to service_role;
