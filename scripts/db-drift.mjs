#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import postgres from "postgres";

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

const TRACKED_TABLES = [
  "profiles",
  "events",
  "worker_heartbeats",
  "outbox_messages",
  "rate_limits",
];

async function assertDrizzleTablesExist(databaseUrl) {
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
      throw new Error(
        `Drizzle schema.ts tables missing after migrations: ${missing.join(", ")}`,
      );
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const databaseUrl = assertLocalDatabaseUrl(process.env.DATABASE_URL);
  console.log("drizzle-kit check…");
  execFileSync("npx", ["drizzle-kit", "check"], { stdio: "inherit" });

  if (process.env.SKIP_DB_SCHEMA_DRIFT === "1") {
    console.log("SKIP_DB_SCHEMA_DRIFT=1 — skipping live schema table check.");
    return;
  }

  console.log("Checking Drizzle-tracked tables exist on local Postgres…");
  await assertDrizzleTablesExist(databaseUrl);
  console.log("db-drift: OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});