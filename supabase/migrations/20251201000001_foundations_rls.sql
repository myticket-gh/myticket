-- profiles
create policy "profiles_select_self" on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());
create policy "profiles_update_self" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "profiles_insert_self" on public.profiles for insert to authenticated
  with check (user_id = auth.uid());

create policy "admin_allowlist_admin" on public.admin_allowlist for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy "organizers_select_member" on public.organizers for select to authenticated
  using (id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());
create policy "organizers_insert_owner" on public.organizers for insert to authenticated
  with check (owner_profile_id = public.current_profile_id());

create policy "organizer_members_select" on public.organizer_members for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());

create policy "events_select_member" on public.events for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());
create policy "events_insert_member" on public.events for insert to authenticated
  with check (organizer_id in (select public.organizer_ids_for_profile()));
create policy "events_update_member" on public.events for update to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()))
  with check (organizer_id in (select public.organizer_ids_for_profile()));

create policy "ticket_tiers_select_member" on public.ticket_tiers for select to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = ticket_tiers.event_id
        and e.organizer_id in (select public.organizer_ids_for_profile())
    )
  );

create policy "orders_select_org" on public.orders for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());
create policy "orders_select_buyer" on public.orders for select to authenticated
  using (buyer_profile_id = public.current_profile_id());

create policy "payments_select_org" on public.payments for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());

create policy "payouts_select_org" on public.payouts for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());

create policy "payout_transfers_select_org" on public.payout_transfers for select to authenticated
  using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin());

create policy "tickets_select_buyer" on public.tickets for select to authenticated
  using (buyer_profile_id = public.current_profile_id());

create policy "inbox_deny_all" on public.inbox_events for all to authenticated using (false);
create policy "inbox_deny_anon" on public.inbox_events for all to anon using (false);

create policy "outbox_deny_all" on public.outbox_messages for all to authenticated using (false);
create policy "outbox_deny_anon" on public.outbox_messages for all to anon using (false);

create policy "audit_select_admin" on public.audit_log for select to authenticated
  using (public.is_platform_admin());

-- Generic organiser member read for stub tables with organizer_id
do $pol$
declare t text;
begin
  foreach t in array array[
    'payout_accounts','ticket_holds','ledger_accounts','payout_holds','organizer_debts',
    'free_pack_usage','organizer_free_ticket_packs','cohost_roles','organizer_verifications','organizer_identities'
  ]
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (organizer_id in (select public.organizer_ids_for_profile()) or public.is_platform_admin())',
      t || '_select_org', t
    );
  end loop;
end $pol$;

-- worker heartbeats: no authenticated policies (service role only via API)

-- rate_limits: no policies (authenticated denied)

grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;