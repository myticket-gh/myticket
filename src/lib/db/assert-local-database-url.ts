/** CI guard: db drift checks must not run against hosted databases. */
export function assertLocalDatabaseUrl(raw: string | undefined): string {
  const url = (raw ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres").trim();
  let parsed: URL;
  try {
    parsed = new URL(url.replace(/^postgresql:/, "postgres:"));
  } catch {
    throw new Error(`DATABASE_URL is not a valid URL (refusing remote drift checks).`);
  }
  const host = parsed.hostname.toLowerCase();
  const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  if (!localHosts.has(host)) {
    throw new Error(
      `DATABASE_URL host "${host}" is not local — drift checks refuse non-localhost targets.`,
    );
  }
  return url;
}

export const DRIZZLE_TRACKED_TABLES = [
  "profiles",
  "events",
  "worker_heartbeats",
  "outbox_messages",
  "rate_limits",
] as const;