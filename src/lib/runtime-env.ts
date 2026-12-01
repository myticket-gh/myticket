export type AppEnvironment = "local" | "staging" | "production";

/**
 * APP_ENV wins when it is set. Otherwise ENVIRONMENT.
 * An unset or unknown value fails closed as production.
 */
export function appEnvironment(env?: { APP_ENV?: string; ENVIRONMENT?: string }): AppEnvironment {
  const source = env ?? process.env;
  const raw = source.APP_ENV ?? source.ENVIRONMENT;
  if (raw === "local" || raw === "staging" || raw === "production") return raw;
  return "production";
}
