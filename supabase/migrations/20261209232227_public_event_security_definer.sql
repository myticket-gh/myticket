-- Same signature as 20251201130000: public.public_event(text, text) returns jsonb.
-- SECURITY DEFINER so anon can call the wrapper without USAGE on schema private.
create or replace function public.public_event(p_slug text, p_key text default '')
returns jsonb language sql stable security definer set search_path = ''
as $$ select private.public_event(p_slug, p_key); $$;
alter function public.public_event(text, text) owner to postgres;
revoke all on function public.public_event(text, text) from public;
grant execute on function public.public_event(text, text) to anon, authenticated, service_role;
