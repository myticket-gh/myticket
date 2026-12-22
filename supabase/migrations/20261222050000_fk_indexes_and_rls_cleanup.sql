-- P2-5: covering indexes for unindexed foreign keys, and one permissive
-- RLS policy per table, role, and command. Access stays the same.

-- Hot money, ticket, and payout foreign keys.
create index if not exists orders_buyer_profile_id_idx
  on public.orders (buyer_profile_id);
create index if not exists tickets_buyer_profile_id_idx
  on public.tickets (buyer_profile_id);
create index if not exists tickets_order_id_idx
  on public.tickets (order_id);
create index if not exists refunds_order_id_idx
  on public.refunds (order_id);
create index if not exists refunds_payment_id_idx
  on public.refunds (payment_id);
create index if not exists refund_items_refund_id_idx
  on public.refund_items (refund_id);
create index if not exists payments_order_id_idx
  on public.payments (order_id);
create index if not exists payments_organizer_id_idx
  on public.payments (organizer_id);
create index if not exists payouts_organizer_id_idx
  on public.payouts (organizer_id);
create index if not exists payout_transfers_payout_id_idx
  on public.payout_transfers (payout_id);
create index if not exists payout_transfers_organizer_id_idx
  on public.payout_transfers (organizer_id);
create index if not exists ticket_transfers_ticket_id_idx
  on public.ticket_transfers (ticket_id);
create index if not exists ticket_transfers_sender_id_idx
  on public.ticket_transfers (sender_id);
create index if not exists ticket_transfers_recipient_profile_id_idx
  on public.ticket_transfers (recipient_profile_id);
create index if not exists ledger_entries_account_id_idx
  on public.ledger_entries (account_id);
create index if not exists ledger_entries_journal_id_idx
  on public.ledger_entries (journal_id);
create index if not exists ledger_journals_organizer_id_idx
  on public.ledger_journals (organizer_id);
create index if not exists ledger_journals_event_id_idx
  on public.ledger_journals (event_id);
create index if not exists ledger_journals_payment_id_idx
  on public.ledger_journals (payment_id);
create index if not exists ledger_journals_refund_id_idx
  on public.ledger_journals (refund_id);
create index if not exists ledger_accounts_event_id_idx
  on public.ledger_accounts (event_id);
create index if not exists ticket_holds_event_id_idx
  on public.ticket_holds (event_id);
create index if not exists ticket_holds_profile_id_idx
  on public.ticket_holds (profile_id);
create index if not exists ticket_tiers_event_id_idx
  on public.ticket_tiers (event_id);

-- Remaining unindexed public foreign keys reported on staging.
create index if not exists account_payout_pauses_organizer_id_idx
  on public.account_payout_pauses (organizer_id);
create index if not exists account_payout_pauses_profile_id_idx
  on public.account_payout_pauses (profile_id);
create index if not exists cohost_roles_organizer_id_idx
  on public.cohost_roles (organizer_id);
create index if not exists date_change_choices_date_change_id_idx
  on public.date_change_choices (date_change_id);
create index if not exists date_change_choices_event_id_idx
  on public.date_change_choices (event_id);
create index if not exists date_changes_event_id_idx
  on public.date_changes (event_id);
create index if not exists event_flags_decided_by_idx
  on public.event_flags (decided_by);
create index if not exists event_flags_organizer_id_idx
  on public.event_flags (organizer_id);
create index if not exists featured_slots_reviewed_by_idx
  on public.featured_slots (reviewed_by);
create index if not exists free_pack_usage_organizer_id_idx
  on public.free_pack_usage (organizer_id);
create index if not exists gate_locks_gate_link_id_idx
  on public.gate_locks (gate_link_id);
create index if not exists limit_requests_decided_by_idx
  on public.limit_requests (decided_by);
create index if not exists limit_requests_event_id_idx
  on public.limit_requests (event_id);
create index if not exists organizer_debts_organizer_id_idx
  on public.organizer_debts (organizer_id);
create index if not exists organizer_free_ticket_packs_event_id_idx
  on public.organizer_free_ticket_packs (event_id);
create index if not exists organizer_free_ticket_packs_organizer_id_idx
  on public.organizer_free_ticket_packs (organizer_id);
create index if not exists organizer_identities_organizer_id_idx
  on public.organizer_identities (organizer_id);
create index if not exists organizer_members_profile_id_idx
  on public.organizer_members (profile_id);
create index if not exists organizer_verifications_reviewed_by_idx
  on public.organizer_verifications (reviewed_by);
create index if not exists organizers_owner_profile_id_idx
  on public.organizers (owner_profile_id);
create index if not exists passkeys_profile_id_idx
  on public.passkeys (profile_id);
create index if not exists payout_accounts_organizer_id_idx
  on public.payout_accounts (organizer_id);
create index if not exists payout_freezes_frozen_by_idx
  on public.payout_freezes (frozen_by);
create index if not exists payout_holds_organizer_id_idx
  on public.payout_holds (organizer_id);
create index if not exists refund_safety_stops_decided_by_idx
  on public.refund_safety_stops (decided_by);
create index if not exists refund_safety_stops_event_id_idx
  on public.refund_safety_stops (event_id);
create index if not exists refund_safety_stops_organizer_id_idx
  on public.refund_safety_stops (organizer_id);
create index if not exists stepup_tokens_profile_id_idx
  on public.stepup_tokens (profile_id);
create index if not exists user_blocks_blocked_by_idx
  on public.user_blocks (blocked_by);
create index if not exists wa_chat_state_profile_id_idx
  on public.wa_chat_state (profile_id);
create index if not exists waitlist_entries_event_id_idx
  on public.waitlist_entries (event_id);

-- Remaining public foreign keys whose only indexes are partial or absent.
create index if not exists coupons_event_id_idx
  on public.coupons (event_id);
create index if not exists event_flags_event_id_idx
  on public.event_flags (event_id);
create index if not exists ledger_accounts_organizer_id_idx
  on public.ledger_accounts (organizer_id);
create index if not exists limit_requests_organizer_id_idx
  on public.limit_requests (organizer_id);
create index if not exists payout_freezes_event_id_idx
  on public.payout_freezes (event_id);
create index if not exists payout_freezes_organizer_id_idx
  on public.payout_freezes (organizer_id);
create index if not exists refund_detail_links_refund_id_idx
  on public.refund_detail_links (refund_id);
create index if not exists refund_items_ticket_id_idx
  on public.refund_items (ticket_id);
create index if not exists ticket_holds_tier_id_idx
  on public.ticket_holds (tier_id);

-- orders: buyer and organiser reads were two permissive SELECT policies.
drop policy if exists "orders_select_org" on public.orders;
drop policy if exists "orders_select_buyer" on public.orders;
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (
    buyer_profile_id = (select private.current_profile_id())
    or organizer_id in (select private.organizer_ids_for_profile())
    or (select private.is_platform_admin())
  );

-- events: published public reads stay open to anon. Authenticated members
-- still see drafts. Drop the redundant anon deny so published SELECT is unique.
drop policy if exists "events_deny_anon" on public.events;
drop policy if exists events_select_published on public.events;
drop policy if exists "events_select_member" on public.events;
drop policy if exists events_select_authenticated on public.events;
create policy events_select_published on public.events
  for select to anon
  using (status = 'published' and visibility = 'public');
create policy events_select_authenticated on public.events
  for select to authenticated
  using (
    organizer_id in (select private.organizer_ids_for_profile())
    or (select private.is_platform_admin())
    or (status = 'published' and visibility = 'public')
  );

-- ticket_tiers: same published-or-member split.
drop policy if exists ticket_tiers_select_published on public.ticket_tiers;
drop policy if exists "ticket_tiers_select_member" on public.ticket_tiers;
drop policy if exists ticket_tiers_select_authenticated on public.ticket_tiers;
create policy ticket_tiers_select_published on public.ticket_tiers
  for select to anon
  using (
    exists (
      select 1 from public.events e
      where e.id = ticket_tiers.event_id
        and e.status = 'published'
        and e.visibility = 'public'
    )
  );
create policy ticket_tiers_select_authenticated on public.ticket_tiers
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = ticket_tiers.event_id
        and (
          e.organizer_id in (select private.organizer_ids_for_profile())
          or (e.status = 'published' and e.visibility = 'public')
        )
    )
  );

-- inbox / outbox: keep one deny-all policy per role.
drop policy if exists "inbox_deny_authenticated_write" on public.inbox_events;
drop policy if exists "inbox_deny_authenticated_update" on public.inbox_events;
drop policy if exists "inbox_deny_authenticated_delete" on public.inbox_events;
drop policy if exists "inbox_deny_anon_write" on public.inbox_events;
drop policy if exists "inbox_deny_all" on public.inbox_events;
drop policy if exists "inbox_deny_anon" on public.inbox_events;
create policy inbox_deny_all on public.inbox_events
  for all to authenticated
  using (false) with check (false);
create policy inbox_deny_anon on public.inbox_events
  for all to anon
  using (false) with check (false);

drop policy if exists "outbox_deny_authenticated_write" on public.outbox_messages;
drop policy if exists "outbox_deny_authenticated_update" on public.outbox_messages;
drop policy if exists "outbox_deny_authenticated_delete" on public.outbox_messages;
drop policy if exists "outbox_deny_anon_write" on public.outbox_messages;
drop policy if exists "outbox_deny_all" on public.outbox_messages;
drop policy if exists "outbox_deny_anon" on public.outbox_messages;
create policy outbox_deny_all on public.outbox_messages
  for all to authenticated
  using (false) with check (false);
create policy outbox_deny_anon on public.outbox_messages
  for all to anon
  using (false) with check (false);

-- ledger_journals: SELECT stays organiser/admin. Writes stay denied, without
-- a second permissive SELECT from FOR ALL.
drop policy if exists "ledger_journals_deny_write" on public.ledger_journals;
drop policy if exists ledger_journals_deny_insert on public.ledger_journals;
drop policy if exists ledger_journals_deny_update on public.ledger_journals;
drop policy if exists ledger_journals_deny_delete on public.ledger_journals;
create policy ledger_journals_deny_insert on public.ledger_journals
  for insert to authenticated
  with check (false);
create policy ledger_journals_deny_update on public.ledger_journals
  for update to authenticated
  using (false) with check (false);
create policy ledger_journals_deny_delete on public.ledger_journals
  for delete to authenticated
  using (false);

-- event_days / event_passes: members still SELECT. Owners still write.
-- FOR ALL on the owner policy duplicated SELECT with the member policy.
drop policy if exists event_days_write_owner on public.event_days;
drop policy if exists event_days_insert_owner on public.event_days;
drop policy if exists event_days_update_owner on public.event_days;
drop policy if exists event_days_delete_owner on public.event_days;
create policy event_days_insert_owner on public.event_days
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );
create policy event_days_update_owner on public.event_days
  for update to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );
create policy event_days_delete_owner on public.event_days
  for delete to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_days.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

drop policy if exists event_passes_write_owner on public.event_passes;
drop policy if exists event_passes_insert_owner on public.event_passes;
drop policy if exists event_passes_update_owner on public.event_passes;
drop policy if exists event_passes_delete_owner on public.event_passes;
create policy event_passes_insert_owner on public.event_passes
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );
create policy event_passes_update_owner on public.event_passes
  for update to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );
create policy event_passes_delete_owner on public.event_passes
  for delete to authenticated
  using (
    exists (
      select 1
      from public.events e
      join public.organizer_members m on m.organizer_id = e.organizer_id
      join public.profiles p on p.id = m.profile_id
      where e.id = event_passes.event_id
        and p.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );
