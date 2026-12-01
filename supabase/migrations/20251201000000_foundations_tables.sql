create extension if not exists "pgcrypto";

do $$ begin create type public.user_role as enum ('buyer', 'organiser', 'admin');
exception when duplicate_object then null; end $$;
do $$ begin create type public.organizer_member_role as enum ('owner', 'cohost');
exception when duplicate_object then null; end $$;
do $$ begin create type public.event_status as enum ('draft', 'published', 'cancelled', 'ended');
exception when duplicate_object then null; end $$;
do $$ begin create type public.payout_mode as enum ('hold_transfer', 'split_next_day');
exception when duplicate_object then null; end $$;
do $$ begin create type public.inbox_status as enum ('received', 'processing', 'processed', 'failed');
exception when duplicate_object then null; end $$;
do $$ begin create type public.outbox_status as enum ('pending', 'leased', 'sent', 'failed', 'dead');
exception when duplicate_object then null; end $$;

create or replace function public.current_profile_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.profiles where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_allowlist a
    join public.profiles p on p.id = a.profile_id where p.user_id = auth.uid()
  );
$$;

create or replace function public.organizer_ids_for_profile()
returns setof uuid language sql stable security definer set search_path = public as $$
  select om.organizer_id from public.organizer_members om
  join public.profiles pr on pr.id = om.profile_id where pr.user_id = auth.uid();
$$;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text,
  phone text,
  role public.user_role not null default 'buyer',
  is_platform_owner boolean not null default false,
  appearance text not null default 'system',
  created_at timestamptz not null default now()
);

create table public.admin_allowlist (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.organizers (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles (id) on delete restrict,
  slug text not null unique,
  display_name text not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table public.organizer_members (
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.organizer_member_role not null default 'owner',
  primary key (organizer_id, profile_id)
);

create table public.organizer_verifications (
  organizer_id uuid primary key references public.organizers (id) on delete cascade,
  ghana_card_verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.organizer_identities (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  ghana_card_hash text,
  payout_account_fingerprint text,
  created_at timestamptz not null default now(),
  unique (ghana_card_hash),
  unique (payout_account_fingerprint)
);

create table public.payout_accounts (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  title text not null default 'Example event',
  slug text not null,
  status public.event_status not null default 'draft',
  capacity int,
  starts_at timestamptz,
  fixed_qr boolean not null default false,
  payout_mode public.payout_mode not null default 'hold_transfer',
  created_at timestamptz not null default now(),
  unique (organizer_id, slug)
);

create table public.ticket_tiers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null default 'General',
  price_cents int not null default 0,
  created_at timestamptz not null default now()
);

create table public.ticket_holds (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.orders (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), buyer_profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.order_items (id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id), created_at timestamptz default now());
create table public.payments (id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.tickets (id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id), buyer_profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.ticket_scans (id uuid primary key default gen_random_uuid(), ticket_id uuid references public.tickets(id), created_at timestamptz default now());
create table public.ticket_transfers (id uuid primary key default gen_random_uuid(), ticket_id uuid references public.tickets(id), created_at timestamptz default now());
create table public.gate_links (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.gate_locks (id uuid primary key default gen_random_uuid(), gate_link_id uuid references public.gate_links(id), created_at timestamptz default now());
create table public.ledger_accounts (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.ledger_entries (id uuid primary key default gen_random_uuid(), account_id uuid references public.ledger_accounts(id), created_at timestamptz default now());
create table public.payout_holds (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.payouts (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.payout_transfers (id uuid primary key default gen_random_uuid(), payout_id uuid references public.payouts(id), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.refunds (id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id), created_at timestamptz default now());
create table public.refund_items (id uuid primary key default gen_random_uuid(), refund_id uuid references public.refunds(id), created_at timestamptz default now());
create table public.organizer_debts (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.coupons (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.promoter_links (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.featured_slots (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.waitlist_entries (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.cohost_roles (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.date_changes (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), created_at timestamptz default now());
create table public.passkeys (id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.stepup_tokens (id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.wa_chat_state (id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id), created_at timestamptz default now());
create table public.free_pack_usage (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());
create table public.organizer_free_ticket_packs (id uuid primary key default gen_random_uuid(), organizer_id uuid references public.organizers(id), created_at timestamptz default now());

create table public.inbox_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  payload jsonb not null default '{}',
  status public.inbox_status not null default 'received',
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

create table public.outbox_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  template_id text,
  payload jsonb not null default '{}',
  status public.outbox_status not null default 'pending',
  tries int not null default 0,
  next_try_at timestamptz,
  lease_owner text,
  lease_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text not null,
  action text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, action, window_start)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_type text not null check (actor_type in ('user', 'system')),
  action text not null,
  resource text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.reports (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());

create table public.worker_heartbeats (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  source text not null default 'minute_worker',
  metadata jsonb not null default '{}'
);

create or replace function public.audit_log_insert_svc(
  p_actor_id uuid, p_actor_type text, p_action text, p_resource text, p_metadata jsonb default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  insert into public.audit_log(actor_id, actor_type, action, resource, metadata)
  values (p_actor_id, p_actor_type, p_action, p_resource, coalesce(p_metadata, '{}'))
  returning id into new_id;
  return new_id;
end; $$;

alter table public.profiles enable row level security;
alter table public.admin_allowlist enable row level security;
alter table public.organizers enable row level security;
alter table public.organizer_members enable row level security;
alter table public.organizer_verifications enable row level security;
alter table public.organizer_identities enable row level security;
alter table public.payout_accounts enable row level security;
alter table public.events enable row level security;
alter table public.ticket_tiers enable row level security;
alter table public.ticket_holds enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_scans enable row level security;
alter table public.ticket_transfers enable row level security;
alter table public.gate_links enable row level security;
alter table public.gate_locks enable row level security;
alter table public.ledger_accounts enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.payout_holds enable row level security;
alter table public.payouts enable row level security;
alter table public.payout_transfers enable row level security;
alter table public.refunds enable row level security;
alter table public.refund_items enable row level security;
alter table public.organizer_debts enable row level security;
alter table public.coupons enable row level security;
alter table public.promoter_links enable row level security;
alter table public.featured_slots enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.cohost_roles enable row level security;
alter table public.date_changes enable row level security;
alter table public.passkeys enable row level security;
alter table public.stepup_tokens enable row level security;
alter table public.wa_chat_state enable row level security;
alter table public.free_pack_usage enable row level security;
alter table public.organizer_free_ticket_packs enable row level security;
alter table public.inbox_events enable row level security;
alter table public.outbox_messages enable row level security;
alter table public.rate_limits enable row level security;
alter table public.audit_log enable row level security;
alter table public.reports enable row level security;
alter table public.worker_heartbeats enable row level security;