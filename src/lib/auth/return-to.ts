function firstValue(value: string | string[] | null | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

function safePath(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) return null;
  return raw;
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
