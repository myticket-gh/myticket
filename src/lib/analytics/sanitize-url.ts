const STRIP_PARAMS = /^(token|code|magic|session|t)$/i;

export function sanitizeUrlForAnalytics(input: string): string {
  try {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://myticket.gh";
    const url = new URL(input, base);
    for (const key of [...url.searchParams.keys()]) {
      if (STRIP_PARAMS.test(key)) {
        url.searchParams.delete(key);
      }
    }
    const qs = url.searchParams.toString();
    const path = url.pathname + (qs ? `?${qs}` : "");
    if (input.startsWith("http://") || input.startsWith("https://")) {
      return `${url.origin}${path}`;
    }
    return path;
  } catch {
    const q = input.indexOf("?");
    if (q === -1) return input;
    const path = input.slice(0, q);
    const params = new URLSearchParams(input.slice(q + 1));
    for (const key of [...params.keys()]) {
      if (STRIP_PARAMS.test(key)) params.delete(key);
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }
}