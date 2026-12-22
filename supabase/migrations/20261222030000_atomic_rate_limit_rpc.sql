-- Atomic rate-limit bump. One INSERT ... ON CONFLICT increment per hit,
-- with aligned windows so expiry starts a new counter. Service role only.

create or replace function public.bump_rate_limit(
  p_bucket text,
  p_limit int,
  p_window_seconds int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_bucket text := pg_catalog.btrim(p_bucket);
  v_window_start timestamptz;
  v_reset_at timestamptz;
  v_count int;
  v_retry int;
  v_allowed boolean;
begin
  if v_bucket is null or pg_catalog.length(v_bucket) = 0 then
    raise exception 'bucket required' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 then
    raise exception 'limit must be >= 1' using errcode = '22023';
  end if;
  if p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'window must be >= 1' using errcode = '22023';
  end if;

  if pg_catalog.length(v_bucket) > 256 then
    v_bucket := 'h:' || pg_catalog.encode(extensions.digest(v_bucket, 'sha256'), 'hex');
  end if;

  v_window_start := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );
  v_reset_at := v_window_start + pg_catalog.make_interval(secs => p_window_seconds);

  insert into public.rate_limits (key, action, window_start, count)
  values (v_bucket, 'bump', v_window_start, 1)
  on conflict (key, action, window_start)
  do update set count = public.rate_limits.count + 1
  returning count into v_count;

  v_allowed := v_count <= p_limit;
  v_retry := greatest(1, pg_catalog.ceil(extract(epoch from (v_reset_at - v_now)))::int);

  return pg_catalog.jsonb_build_object(
    'allowed', v_allowed,
    'remaining', greatest(0, p_limit - v_count),
    'retry_after_seconds', case when v_allowed then 0 else v_retry end,
    'reset_at', v_reset_at,
    'count', v_count
  );
end;
$$;

revoke all on function public.bump_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.bump_rate_limit(text, int, int) to service_role;
