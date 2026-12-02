const STRIP_PARAMS = /^(token|code|magic|session|t|reference|ref|pass)$/i;
const TICKET_VALUE = /(?:mt_|free_|pk_)[A-Za-z0-9_-]+/g;
const SEEN_KEY = "myticket-ticket-seen";

let ticketSeen = false;

function redactTicketValues(value: string): string {
  return value.replace(TICKET_VALUE, "[redacted]");
}

function queryFrom(params: URLSearchParams): string {
  const parts: string[] = [];
  for (const [key, value] of params) {
    if (STRIP_PARAMS.test(key)) continue;
    parts.push(`${key}=${redactTicketValues(value)}`);
  }
  return parts.join("&");
}

export function sanitizeUrlForAnalytics(input: string): string {
  try {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://myticket.gh";
    const url = new URL(input, base);
    const qs = queryFrom(url.searchParams);
    const path = `${redactPath(url.pathname)}${qs ? `?${qs}` : ""}`;
    const full = input.startsWith("http://") || input.startsWith("https://") ? `${url.origin}${path}` : path;
    return redactTicketValues(full);
  } catch {
    return redactTicketValues(input);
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

export function noteTicketPage(pathname: string): void {
  if (!isSecretTicketPath(pathname)) return;
  ticketSeen = true;
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* Private mode and node tests keep the in-memory flag. */
  }
}

export function ticketPageSeen(): boolean {
  if (ticketSeen) return true;
  try {
    ticketSeen = sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    ticketSeen = false;
  }
  return ticketSeen;
}

export function resetTicketPageSeen(): void {
  ticketSeen = false;
  try {
    sessionStorage.removeItem(SEEN_KEY);
  } catch {
    /* node */
  }
}

type AnalyticsCrumb = { category?: string; data?: Record<string, unknown> };

type AnalyticsEvent = {
  request?: { url?: string; headers?: Record<string, string>; data?: unknown; query_string?: unknown };
  extra?: Record<string, unknown>;
  breadcrumbs?: AnalyticsCrumb[];
};

function scrubUnknown(value: unknown): unknown {
  if (typeof value === "string") return sanitizeUrlForAnalytics(value);
  if (Array.isArray(value)) return value.map(scrubUnknown);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = scrubUnknown(item);
    return out;
  }
  return value;
}

function isTicketApiFetch(crumb: AnalyticsCrumb): boolean {
  const category = (crumb.category ?? "").toLowerCase();
  if (category !== "fetch" && category !== "xhr") return false;
  const url = typeof crumb.data?.url === "string" ? crumb.data.url : "";
  if (!url) return false;
  try {
    const path = new URL(url, "https://myticket.gh").pathname;
    return path.startsWith("/api/tickets/") || path === "/api/checkout/status" || path.startsWith("/api/checkout/status/");
  } catch {
    return url.includes("/api/tickets/") || url.includes("/api/checkout/status");
  }
}

/** Drop fetch breadcrumbs for ticket and checkout status calls. Scrub the rest. */
export function scrubSentryBreadcrumb<T extends AnalyticsCrumb>(crumb: T): T | null {
  if (isTicketApiFetch(crumb)) return null;
  const next = structuredClone(crumb);
  if (next.data) {
    for (const field of Object.keys(next.data)) {
      const value = next.data[field];
      if (typeof value === "string") next.data[field] = sanitizeUrlForAnalytics(value);
    }
  }
  return next;
}

/** Redact ticket links in the request, extra data, and breadcrumb paths. */
export function scrubAnalyticsEvent<T extends AnalyticsEvent>(event: T): T {
  const next = structuredClone(event);
  if (next.request?.url) next.request.url = sanitizeUrlForAnalytics(next.request.url);
  if (next.request && "query_string" in next.request) {
    next.request.query_string = scrubUnknown(next.request.query_string);
  }
  if (next.request && "data" in next.request) next.request.data = scrubUnknown(next.request.data);
  const headers = next.request?.headers;
  if (headers) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "referer") headers[key] = sanitizeUrlForAnalytics(headers[key] ?? "");
    }
  }
  if (next.extra) next.extra = scrubUnknown(next.extra) as T["extra"];
  if (next.breadcrumbs) {
    const kept: AnalyticsCrumb[] = [];
    for (const crumb of next.breadcrumbs) {
      const clean = scrubSentryBreadcrumb(crumb);
      if (clean) kept.push(clean);
    }
    next.breadcrumbs = kept;
  }
  return next;
}
