drop policy if exists "profiles_update_self" on public.profiles;

create policy "profiles_update_self" on public.profiles for update to authenticated
  using (user_id = auth.uid() and id = public.current_profile_id())
  with check (user_id = auth.uid() and id = public.current_profile_id());