#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const ROOT = join(import.meta.dirname, "..");
const TYPES_PATH = join(ROOT, "src/lib/supabase/database.types.ts");
const DRIZZLE_JOURNAL = join(ROOT, "supabase/migrations/meta/_journal.json");

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

function assertLocalDatabaseUrl(raw) {
  const url = (raw ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres").trim();
  let parsed;
  try {
    parsed = new URL(url.replace(/^postgresql:/, "postgres:"));
  } catch {
    throw new Error("DATABASE_URL is not a valid URL (refusing remote drift checks).");
  }
  if (!LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `DATABASE_URL host "${parsed.hostname}" is not local — drift checks refuse non-localhost targets.`,
    );
  }
  return url;
}

function assertGeneratedTypes() {
  if (!existsSync(TYPES_PATH)) {
    throw new Error(`Missing generated Supabase types at ${TYPES_PATH}`);
  }
  const text = readFileSync(TYPES_PATH, "utf8");
  if (!text.includes("export type Database")) {
    throw new Error("database.types.ts does not export Database — regenerate with supabase gen types.");
  }
  console.log("database.types.ts present");
}

function assertNoDrizzleJournalArtifact() {
  if (existsSync(DRIZZLE_JOURNAL)) {
    throw new Error(
      `Unexpected ${DRIZZLE_JOURNAL} — remove it (Drizzle is retired; migrations are SQL-only).`,
    );
  }
}

const TRACKED_TABLES = [
  "profiles",
  "events",
  "worker_heartbeats",
  "outbox_messages",
  "rate_limits",
];

async function assertCoreTablesExist(databaseUrl) {
  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  try {
    const rows = await sql`
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_name = any(${TRACKED_TABLES})
    `;
    const found = new Set(rows.map((r) => r.table_name));
    const missing = TRACKED_TABLES.filter((t) => !found.has(t));
    if (missing.length > 0) {
      throw new Error(`Core public tables missing after migrations: ${missing.join(", ")}`);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  assertNoDrizzleJournalArtifact();
  assertGeneratedTypes();

  if (process.env.SKIP_DB_SCHEMA_DRIFT === "1") {
    console.log("SKIP_DB_SCHEMA_DRIFT=1 — skipping live schema table check.");
    return;
  }

  const databaseUrl = assertLocalDatabaseUrl(process.env.DATABASE_URL);
  console.log("Checking core public tables exist on local Postgres…");
  await assertCoreTablesExist(databaseUrl);
  console.log("db-drift: OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});