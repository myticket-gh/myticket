# Database tests (Slice 0)

RLS suite lives in `database/rls_cross_organizer.sql` (RLS-01–RLS-07).

## Local

```bash
supabase start
supabase db reset   # applies migrations + seed.sql
supabase test db
```

## CI

GitHub Actions runs `supabase start`, `supabase db reset`, and `supabase test db` on every PR.