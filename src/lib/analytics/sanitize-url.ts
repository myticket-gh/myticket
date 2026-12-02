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
    const path = `${redactPath(url.pathname)}${qs ? `?${qs}` : ""}`;
    if (input.startsWith("http://") || input.startsWith("https://")) {
      return `${url.origin}${path}`;
    }
    return path;
  } catch {
    const q = input.indexOf("?");
    if (q === -1) return input;
    const path = redactPath(input.slice(0, q));
    const params = new URLSearchParams(input.slice(q + 1));
    for (const key of [...params.keys()]) {
      if (STRIP_PARAMS.test(key)) params.delete(key);
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }
}

const SECRET_SEGMENT = /^(?:mt_|free_|pk_)[A-Za-z0-9_-]+$|^[A-Za-z0-9_-]{22,}$/;

function redactPath(pathname: string): string {
  const parts = pathname.split("/");
  if ((parts[1] === "c" || parts[1] === "pass") && parts.length > 2) return `/${parts[1]}/[redacted]`;
  return parts.map((part, index) => (index > 0 && SECRET_SEGMENT.test(part) ? "[redacted]" : part)).join("/");
}

export function isSecretTicketPath(pathname: string): boolean {
  return pathname === "/c" || pathname.startsWith("/c/") || pathname.startsWith("/pass/") || pathname.startsWith("/tickets/");
}

type AnalyticsEvent = {
  request?: { url?: string; headers?: Record<string, string> };
  breadcrumbs?: Array<{ data?: Record<string, unknown> }>;
};

function scrubField(value: unknown): unknown {
  return typeof value === "string" ? sanitizeUrlForAnalytics(value) : value;
}

/** Redact ticket links in the request URL, the referrer, and breadcrumb paths. */
export function scrubAnalyticsEvent<T extends AnalyticsEvent>(event: T): T {
  const next = structuredClone(event);
  if (next.request?.url) next.request.url = sanitizeUrlForAnalytics(next.request.url);
  const headers = next.request?.headers;
  if (headers) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "referer") headers[key] = sanitizeUrlForAnalytics(headers[key] ?? "");
    }
  }
  for (const crumb of next.breadcrumbs ?? []) {
    const data = crumb.data;
    if (!data) continue;
    for (const field of ["url", "from", "to"]) data[field] = scrubField(data[field]);
  }
  return next;
}