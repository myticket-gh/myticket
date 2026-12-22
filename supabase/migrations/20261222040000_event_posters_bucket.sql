-- Public event poster bucket. CI unit tests apply every migration on plain
-- Postgres, which has no storage schema, so this is a no-op unless storage exists.

do $posters$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'event-posters',
    'event-posters',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
  )
  ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

  execute 'drop policy if exists event_posters_public_read on storage.objects';
  execute $policy$
    create policy event_posters_public_read
      on storage.objects
      for select
      to anon, authenticated
      using (bucket_id = 'event-posters')
  $policy$;
end
$posters$;
