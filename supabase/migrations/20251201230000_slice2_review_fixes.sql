-- Slice 2 review: a reused free-claim key must not return another phone's order,
-- and ticket ciphertext must stay unreachable even after a later select grant.

create table public.ticket_secrets (
  ticket_id uuid primary key references public.tickets (id) on delete cascade,
  private_key_ciphertext text not null,
  backup_ciphertext text not null,
  key_id text not null
);

insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
select id, private_key_ciphertext, backup_ciphertext, key_id
from public.tickets
where private_key_ciphertext is not null
  and backup_ciphertext is not null
  and key_id is not null;

alter table public.tickets
  drop column private_key_ciphertext,
  drop column backup_ciphertext,
  drop column key_id;

drop policy if exists tickets_select_buyer on public.tickets;

alter table public.ticket_secrets enable row level security;
alter table public.ticket_secrets force row level security;
revoke all on public.ticket_secrets from public, anon, authenticated;
grant select, insert, update on public.ticket_secrets to service_role;

create policy ticket_secrets_deny_anon on public.ticket_secrets
  for all to anon using (false) with check (false);
create policy ticket_secrets_deny_auth on public.ticket_secrets
  for all to authenticated using (false) with check (false);

comment on table public.ticket_secrets is
  'Encrypted per-ticket private key and backup code. service_role only. RLS has no allow policy, so a later select grant still returns no rows.';

create or replace function private.insert_issued_ticket(
  p_order_id uuid,
  p_seq int,
  p_event_id uuid,
  p_tier_id uuid,
  p_holder_name text,
  p_public_token text,
  p_public_key text,
  p_private_ciphertext text,
  p_key_id text,
  p_backup_ciphertext text,
  p_fixed_qr boolean
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_id uuid;
  v_seq int;
  v_token text;
  v_name text;
  v_public text;
  v_revocation int;
  v_fixed boolean;
  v_private text;
  v_backup text;
  v_kid text;
begin
  if p_public_token is null or length(p_public_token) < 16 or p_seq is null or p_seq < 0 or p_seq > 9 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  select status into v_status from public.orders where id = p_order_id;
  if v_status is distinct from 'paid' then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  insert into public.tickets (
    order_id, seq, event_id, tier_id, holder_name, public_token, public_key, fixed_qr, revocation
  ) values (
    p_order_id, p_seq, p_event_id, p_tier_id, p_holder_name, p_public_token, p_public_key,
    coalesce(p_fixed_qr, false), 0
  )
  returning id, seq, public_token, holder_name, public_key, revocation, fixed_qr
  into v_id, v_seq, v_token, v_name, v_public, v_revocation, v_fixed;

  insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
  values (v_id, p_private_ciphertext, p_backup_ciphertext, p_key_id);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'replay', false,
    'seq', v_seq,
    'public_token', v_token,
    'holder_name', v_name,
    'public_key', v_public,
    'private_ciphertext', p_private_ciphertext,
    'backup_ciphertext', p_backup_ciphertext,
    'key_id', p_key_id,
    'revocation', v_revocation,
    'fixed_qr', v_fixed
  );
exception
  when unique_violation then
    select ticket.seq, ticket.public_token, ticket.holder_name, ticket.public_key,
           ticket.revocation, ticket.fixed_qr, secret.private_key_ciphertext,
           secret.backup_ciphertext, secret.key_id
      into v_seq, v_token, v_name, v_public, v_revocation, v_fixed, v_private, v_backup, v_kid
      from public.tickets as ticket
      join public.ticket_secrets as secret on secret.ticket_id = ticket.id
     where ticket.order_id = p_order_id and ticket.seq = p_seq;
    if v_token is null then
      return pg_catalog.jsonb_build_object('ok', false);
    end if;
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'replay', true,
      'seq', v_seq,
      'public_token', v_token,
      'holder_name', v_name,
      'public_key', v_public,
      'private_ciphertext', v_private,
      'backup_ciphertext', v_backup,
      'key_id', v_kid,
      'revocation', v_revocation,
      'fixed_qr', v_fixed
    );
end;
$$;

create or replace function private.list_issued_tickets(p_order_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'seq', ticket.seq,
    'public_token', ticket.public_token,
    'holder_name', ticket.holder_name,
    'public_key', ticket.public_key,
    'private_ciphertext', secret.private_key_ciphertext,
    'backup_ciphertext', secret.backup_ciphertext,
    'key_id', secret.key_id,
    'revocation', ticket.revocation,
    'fixed_qr', ticket.fixed_qr
  ) order by ticket.seq), '[]'::jsonb)
  from public.tickets as ticket
  join public.ticket_secrets as secret on secret.ticket_id = ticket.id
  where ticket.order_id = p_order_id and ticket.seq is not null;
$$;

create or replace function private.pass_for_token(p_token text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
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
    and o.status = 'paid'
  limit 1;
$$;

create or replace function private.free_claim(
  p_event_id uuid,
  p_tier_id uuid,
  p_quantity int,
  p_buyer_name text,
  p_buyer_phone text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_event public.events%rowtype;
  v_tier public.ticket_tiers%rowtype;
  v_held int;
  v_paid int;
  v_people int;
  v_phone_used int;
  v_free_used int;
  v_need int;
  v_pack_left int;
  v_pack_id uuid;
  v_take int;
  v_order_id uuid;
  v_existing uuid;
  v_existing_phone text;
begin
  if p_idempotency_key is null or length(pg_catalog.btrim(p_idempotency_key)) < 16 then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_buyer_name is null or length(pg_catalog.btrim(p_buyer_name)) < 1 or length(pg_catalog.btrim(p_buyer_name)) > 60
     or pg_catalog.btrim(p_buyer_name) !~ '[[:alnum:]]' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if p_buyer_phone is null or p_buyer_phone !~ '^\+233[0-9]{9}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;

  select id, buyer_phone into v_existing, v_existing_phone
    from public.orders where idempotency_key = p_idempotency_key;
  if v_existing is not null then
    if v_existing_phone is distinct from p_buyer_phone then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'idempotency_conflict');
    end if;
    return pg_catalog.jsonb_build_object('ok', true, 'replay', true, 'order_id', v_existing);
  end if;

  select organizer_id into v_org from public.events where id = p_event_id;
  if v_org is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  perform 1 from public.organizers where id = v_org for update;
  select * into v_event from public.events where id = p_event_id for update;
  select * into v_tier from public.ticket_tiers
    where id = p_tier_id and event_id = p_event_id for update;
  if v_tier.id is null or v_event.status <> 'published' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_on_sale');
  end if;
  if v_tier.price_pesewas <> 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_free');
  end if;
  if p_quantity < 1 or p_quantity > 10 or p_quantity * v_tier.admits_count > 10 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'too_many_people');
  end if;

  v_people := p_quantity * v_tier.admits_count;

  select coalesce(sum(oi.quantity * oi.admits_count), 0) into v_phone_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.buyer_phone = p_buyer_phone and o.status = 'paid';
  if v_phone_used + v_people > 10 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'phone_limit');
  end if;

  select coalesce(sum(h.quantity), 0) into v_held
  from public.ticket_holds h
  where h.tier_id = p_tier_id and h.status = 'active' and h.expires_at > pg_catalog.now();
  select coalesce(sum(oi.quantity), 0) into v_paid
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.tier_id = p_tier_id and o.status = 'paid';
  if v_tier.quantity - v_held - v_paid < p_quantity then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'sold_out');
  end if;

  select coalesce(sum(oi.quantity * oi.admits_count), 0) into v_free_used
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.event_id = p_event_id and o.status = 'paid' and o.face_value_pesewas = 0;

  v_need := greatest(0, v_free_used + v_people - v_event.free_ticket_allowance);
  if v_need > 0 then
    select coalesce(sum(tickets_bought - tickets_used), 0) into v_pack_left
    from public.organizer_free_ticket_packs
    where event_id = p_event_id and status = 'paid';
    if v_pack_left < v_need then
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'allowance');
    end if;
    while v_need > 0 loop
      select id, least(tickets_bought - tickets_used, v_need)
        into v_pack_id, v_take
      from public.organizer_free_ticket_packs
      where event_id = p_event_id and status = 'paid' and tickets_bought > tickets_used
      order by created_at
      limit 1
      for update;
      exit when v_pack_id is null;
      update public.organizer_free_ticket_packs
      set tickets_used = tickets_used + v_take
      where id = v_pack_id;
      v_need := v_need - v_take;
    end loop;
  end if;

  insert into public.orders (
    organizer_id, event_id, status, buyer_name, buyer_phone, currency,
    ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas,
    face_value_pesewas, idempotency_key, outcome
  ) values (
    v_org, p_event_id, 'paid', pg_catalog.btrim(p_buyer_name), p_buyer_phone, 'GHS',
    0, 0, 0, 0, 0, p_idempotency_key, 'free'
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas, line_booking_fee_pesewas
  ) values (
    v_order_id, p_tier_id, p_quantity, 0, v_tier.admits_count, 0, 0
  );

  return pg_catalog.jsonb_build_object('ok', true, 'replay', false, 'order_id', v_order_id, 'name', pg_catalog.btrim(p_buyer_name));
end;
$$;
