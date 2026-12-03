import postgres from "postgres";

/**
 * Hosted Supabase keeps pgcrypto in `extensions`. Install it there before
 * migrations so `create extension if not exists pgcrypto` does not land in `public`.
 */
export async function installHostedPgcrypto(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    create schema if not exists extensions;
    create extension if not exists pgcrypto with schema extensions;
    grant usage on schema extensions to postgres, service_role, authenticated, anon;
  `);
}
