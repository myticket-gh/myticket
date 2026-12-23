const RETURN_ORIGIN = "https://myticket.gh";

function firstValue(value: string | string[] | null | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

function safePath(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.includes("\\") || raw.includes("://")) return null;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 32 || code === 127) return null;
  }
  try {
    const resolved = new URL(raw, RETURN_ORIGIN);
    if (resolved.origin !== RETURN_ORIGIN) return null;
    if (resolved.username || resolved.password) return null;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}

export function readReturnTo(
  params: URLSearchParams | { get(name: string): string | null } | Record<string, string | string[] | undefined>,
): string {
  const read = (name: string): string => {
    if (params instanceof URLSearchParams || typeof (params as { get?: unknown }).get === "function") {
      return firstValue((params as { get(name: string): string | null }).get(name));
    }
    return firstValue((params as Record<string, string | string[] | undefined>)[name]);
  };
  return safePath(read("returnTo")) ?? safePath(read("next")) ?? "/";
}

export function signInHref(returnTo: string): string {
  const path = safePath(returnTo) ?? "/";
  return `/auth/sign-in?returnTo=${encodeURIComponent(path)}`;
}
