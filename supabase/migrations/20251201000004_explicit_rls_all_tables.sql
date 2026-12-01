grant execute on function public.is_platform_admin() to authenticated, anon;

-- Service-role-only tables: explicit deny for anon + authenticated (deny by default, documented)
create policy "rate_limits_deny_authenticated" on public.rate_limits for all to authenticated using (false) with check (false);
create policy "rate_limits_deny_anon" on public.rate_limits for all to anon using (false) with check (false);

create policy "worker_heartbeats_deny_authenticated" on public.worker_heartbeats for all to authenticated using (false) with check (false);
create policy "worker_heartbeats_deny_anon" on public.worker_heartbeats for all to anon using (false) with check (false);

-- inbox/outbox: ensure write denied, not only read
create policy "inbox_deny_authenticated_write" on public.inbox_events for insert to authenticated with check (false);
create policy "inbox_deny_authenticated_update" on public.inbox_events for update to authenticated using (false);
create policy "inbox_deny_authenticated_delete" on public.inbox_events for delete to authenticated using (false);
create policy "inbox_deny_anon_write" on public.inbox_events for insert to anon with check (false);

create policy "outbox_deny_authenticated_write" on public.outbox_messages for insert to authenticated with check (false);
create policy "outbox_deny_authenticated_update" on public.outbox_messages for update to authenticated using (false);
create policy "outbox_deny_authenticated_delete" on public.outbox_messages for delete to authenticated using (false);
create policy "outbox_deny_anon_write" on public.outbox_messages for insert to anon with check (false);

-- audit: no direct insert/update/delete for authenticated
create policy "audit_deny_authenticated_insert" on public.audit_log for insert to authenticated with check (false);
create policy "audit_deny_authenticated_update" on public.audit_log for update to authenticated using (false);
create policy "audit_deny_authenticated_delete" on public.audit_log for delete to authenticated using (false);

-- reports: admin-only read
create policy "reports_select_admin" on public.reports for select to authenticated using (public.is_platform_admin());
create policy "reports_deny_writes" on public.reports for all to authenticated using (false) with check (false);

-- organizer_members: member visibility only
create policy "organizer_members_insert_member" on public.organizer_members for insert to authenticated
  with check (organizer_id in (select public.organizer_ids_for_profile()));
create policy "organizer_members_deny_cross_update" on public.organizer_members for update to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()))
  with check (organizer_id in (select public.organizer_ids_for_profile()));

create policy "organizers_update_member" on public.organizers for update to authenticated
  using (id in (select public.organizer_ids_for_profile()))
  with check (id in (select public.organizer_ids_for_profile()));

-- event-scoped reads
create policy "ticket_holds_select" on public.ticket_holds for select to authenticated
  using (
    profile_id = public.current_profile_id()
    or exists (
      select 1 from public.events e
      where e.id = ticket_holds.event_id
        and e.organizer_id in (select public.organizer_ids_for_profile())
    )
    or public.is_platform_admin()
  );

create policy "coupons_select_member" on public.coupons for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = coupons.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "promoter_links_select_member" on public.promoter_links for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = promoter_links.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "featured_slots_select_member" on public.featured_slots for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = featured_slots.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "waitlist_entries_select_member" on public.waitlist_entries for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = waitlist_entries.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "date_changes_select_member" on public.date_changes for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = date_changes.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "gate_links_select_member" on public.gate_links for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = gate_links.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

create policy "gate_locks_select_member" on public.gate_locks for select to authenticated
  using (
    exists (
      select 1 from public.gate_links gl
      join public.events e on e.id = gl.event_id
      where gl.id = gate_locks.gate_link_id
        and e.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

-- order-linked
create policy "order_items_select" on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          o.organizer_id in (select public.organizer_ids_for_profile())
          or o.buyer_profile_id = public.current_profile_id()
          or public.is_platform_admin()
        )
    )
  );

create policy "refunds_select" on public.refunds for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = refunds.order_id
        and (
          o.organizer_id in (select public.organizer_ids_for_profile())
          or o.buyer_profile_id = public.current_profile_id()
          or public.is_platform_admin()
        )
    )
  );

create policy "refund_items_select" on public.refund_items for select to authenticated
  using (
    exists (
      select 1 from public.refunds r
      join public.orders o on o.id = r.order_id
      where r.id = refund_items.refund_id
        and (
          o.organizer_id in (select public.organizer_ids_for_profile())
          or o.buyer_profile_id = public.current_profile_id()
          or public.is_platform_admin()
        )
    )
  );

create policy "ledger_entries_select" on public.ledger_entries for select to authenticated
  using (
    exists (
      select 1 from public.ledger_accounts la
      where la.id = ledger_entries.account_id
        and la.organizer_id in (select public.organizer_ids_for_profile())
    ) or public.is_platform_admin()
  );

-- ticket scans/transfers via ticket buyer or org via order
create policy "ticket_scans_select" on public.ticket_scans for select to authenticated
  using (
    exists (
      select 1 from public.tickets t
      join public.orders o on o.id = t.order_id
      where t.id = ticket_scans.ticket_id
        and (
          t.buyer_profile_id = public.current_profile_id()
          or o.organizer_id in (select public.organizer_ids_for_profile())
          or public.is_platform_admin()
        )
    )
  );

create policy "ticket_transfers_select" on public.ticket_transfers for select to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_transfers.ticket_id
        and t.buyer_profile_id = public.current_profile_id()
    ) or public.is_platform_admin()
  );

-- profile-scoped
create policy "passkeys_select_self" on public.passkeys for select to authenticated
  using (profile_id = public.current_profile_id() or public.is_platform_admin());
create policy "stepup_tokens_select_self" on public.stepup_tokens for select to authenticated
  using (profile_id = public.current_profile_id() or public.is_platform_admin());
create policy "wa_chat_state_select_self" on public.wa_chat_state for select to authenticated
  using (profile_id = public.current_profile_id() or public.is_platform_admin());

-- Deny writes on all stub domain tables for authenticated unless already covered (default deny with RLS on)
create policy "ticket_tiers_deny_cross_insert" on public.ticket_tiers for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = ticket_tiers.event_id and e.organizer_id in (select public.organizer_ids_for_profile())
    )
  );

create policy "payouts_deny_cross_insert" on public.payouts for insert to authenticated
  with check (organizer_id in (select public.organizer_ids_for_profile()));

create policy "payments_deny_cross_insert" on public.payments for insert to authenticated
  with check (organizer_id in (select public.organizer_ids_for_profile()));

create policy "payout_transfers_deny_cross_insert" on public.payout_transfers for insert to authenticated
  with check (organizer_id in (select public.organizer_ids_for_profile()));

-- Explicit deny all for anon on user tables (defense in depth)
do $anon$
declare t text;
begin
  foreach t in array array[
    'profiles','organizers','events','orders','payments','payouts','tickets','inbox_events','outbox_messages',
    'rate_limits','worker_heartbeats','audit_log','reports'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all to anon using (false) with check (false)',
      t || '_deny_anon', t
    );
  end loop;
end $anon$;