-- Supabase security advisor: definer functions, extensions schema, RLS policy perf.

create schema if not exists extensions;
create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated, service_role, postgres;
grant usage on schema extensions to postgres, service_role;

-- pg_cron / pg_net (hosted staging often has pg_net in public)
create extension if not exists pg_cron with schema extensions;

do $net$
declare
  net_in_public boolean;
begin
  select exists (
    select 1
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_net' and n.nspname = 'public'
  ) into net_in_public;

  if net_in_public then
    if to_regclass('cron.job') is not null
       and exists (
         select 1
         from cron.job
         where command ilike '%net.%' or command ilike '%http_post%'
       )
    then
      raise exception
        'pg_net is in schema public but cron.job references pg_net; unschedule jobs before migration';
    end if;

    drop extension pg_net;
    create extension pg_net with schema extensions;
  elsif not exists (select 1 from pg_extension where extname = 'pg_net') then
    create extension pg_net with schema extensions;
  end if;
end;
$net$;

-- Private SECURITY DEFINER helpers (not exposed on Data API; used from RLS + service role)
create or replace function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where user_id = (select auth.uid()) limit 1;
$$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_allowlist a
    join public.profiles p on p.id = a.profile_id
    where p.user_id = (select auth.uid())
  );
$$;

create or replace function private.organizer_ids_for_profile()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select om.organizer_id
  from public.organizer_members om
  join public.profiles pr on pr.id = om.profile_id
  where pr.user_id = (select auth.uid());
$$;

create or replace function private.audit_log_insert_svc(
  p_actor_id uuid,
  p_actor_type text,
  p_action text,
  p_resource text,
  p_metadata jsonb default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  insert into public.audit_log(actor_id, actor_type, action, resource, metadata)
  values (p_actor_id, p_actor_type, p_action, p_resource, coalesce(p_metadata, '{}'))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function private.sweep_expired_outbox_leases()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  updated int;
begin
  update public.outbox_messages
  set status = 'pending', lease_owner = null, lease_expires_at = null
  where status = 'leased'
    and lease_expires_at is not null
    and lease_expires_at < now();
  get diagnostics updated = row_count;
  return updated;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', new.email), 'buyer')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- Rewrite existing policies to private.* helpers and (select auth.uid()) perf pattern
do $policies$
declare
  pol record;
  new_qual text;
  new_wcheck text;
  roles_clause text;
  cmd text;
  permissive text;
  sql text;
begin
  for pol in
    select *
    from pg_policies
    where schemaname = 'public'
  loop
    new_qual := pol.qual;
    new_wcheck := pol.with_check;

    if new_qual is not null then
      new_qual := replace(new_qual, 'public.current_profile_id()', 'private.current_profile_id()');
      new_qual := replace(new_qual, 'public.is_platform_admin()', 'private.is_platform_admin()');
      new_qual := replace(new_qual, 'public.organizer_ids_for_profile()', 'private.organizer_ids_for_profile()');
      new_qual := regexp_replace(
        new_qual,
        '(?<!private\.)\m(current_profile_id|is_platform_admin|organizer_ids_for_profile)\(',
        'private.\1(',
        'g'
      );
      new_qual := regexp_replace(new_qual, '(?<!select )\mauth\.uid\(\)', '(select auth.uid())', 'g');
    end if;

    if new_wcheck is not null then
      new_wcheck := replace(new_wcheck, 'public.current_profile_id()', 'private.current_profile_id()');
      new_wcheck := replace(new_wcheck, 'public.is_platform_admin()', 'private.is_platform_admin()');
      new_wcheck := replace(new_wcheck, 'public.organizer_ids_for_profile()', 'private.organizer_ids_for_profile()');
      new_wcheck := regexp_replace(
        new_wcheck,
        '(?<!private\.)\m(current_profile_id|is_platform_admin|organizer_ids_for_profile)\(',
        'private.\1(',
        'g'
      );
      new_wcheck := regexp_replace(new_wcheck, '(?<!select )\mauth\.uid\(\)', '(select auth.uid())', 'g');
    end if;

    select string_agg(quote_ident(r), ', ')
    into roles_clause
    from unnest(pol.roles) as r;

    cmd := pol.cmd;
    permissive := case
      when pol.permissive::text in ('t', 'true', 'PERMISSIVE') then 'PERMISSIVE'
      else 'RESTRICTIVE'
    end;

    execute format('drop policy %I on public.%I', pol.policyname, pol.tablename);

    sql := format(
      'create policy %I on public.%I as %s for %s',
      pol.policyname,
      pol.tablename,
      permissive,
      cmd
    );

    if roles_clause is not null and roles_clause <> '' then
      sql := sql || format(' to %s', roles_clause);
    end if;

    if new_qual is not null then
      sql := sql || format(' using (%s)', new_qual);
    end if;

    if new_wcheck is not null then
      sql := sql || format(' with check (%s)', new_wcheck);
    end if;

    execute sql;
  end loop;
end;
$policies$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Drop public definer copies (PostgREST must not expose SECURITY DEFINER in public)
drop function if exists public.current_profile_id();
drop function if exists public.is_platform_admin();
drop function if exists public.organizer_ids_for_profile();
drop function if exists public.audit_log_insert_svc(uuid, text, text, text, jsonb);
drop function if exists public.sweep_expired_outbox_leases();
drop function if exists public.handle_new_user();

-- Thin SECURITY INVOKER wrappers for allowed PostgREST RPC callers only
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_platform_admin();
$$;

create or replace function public.sweep_expired_outbox_leases()
returns int
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.sweep_expired_outbox_leases();
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

revoke all on function public.sweep_expired_outbox_leases() from public, anon, authenticated;
grant execute on function public.sweep_expired_outbox_leases() to service_role;

-- Explicit grants: RLS helpers for authenticated only; worker/audit for service_role only
revoke all on function private.current_profile_id() from public, anon;
revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.organizer_ids_for_profile() from public, anon;
revoke all on function private.audit_log_insert_svc(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function private.sweep_expired_outbox_leases() from public, anon, authenticated;
revoke all on function private.handle_new_user() from public, anon, authenticated;

grant execute on function private.current_profile_id() to authenticated, service_role;
grant execute on function private.is_platform_admin() to authenticated, service_role;
grant execute on function private.organizer_ids_for_profile() to authenticated, service_role;
grant execute on function private.audit_log_insert_svc(uuid, text, text, text, jsonb) to service_role;
grant execute on function private.sweep_expired_outbox_leases() to service_role;

alter default privileges for role postgres in schema public revoke execute on functions from public;
alter default privileges for role postgres in schema private revoke execute on functions from public;
alter default privileges for role postgres in schema extensions revoke execute on functions from public;