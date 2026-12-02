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
  message?: unknown;
  exception?: unknown;
  tags?: unknown;
  contexts?: unknown;
  logentry?: unknown;
  request?: { url?: string; headers?: Record<string, string>; data?: unknown; query_string?: unknown };
  extra?: Record<string, unknown>;
  breadcrumbs?: AnalyticsCrumb[];
};

const WALK_NODES = 400;
const WALK_DEPTH = 12;

function scrubString(value: string): string {
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return sanitizeUrlForAnalytics(value);
  return value.replace(TICKET_VALUE, "[redacted]");
}

/** Redact ticket text in every string. Stop at a fixed size and replace the rest. */
export function scrubAnalyticsTree(value: unknown, depth = 0, budget = { left: WALK_NODES }): unknown {
  if (depth > WALK_DEPTH || budget.left <= 0) return "[redacted]";
  budget.left -= 1;
  if (typeof value === "string") return scrubString(value);
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) return value.map((item) => scrubAnalyticsTree(item, depth + 1, budget));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) out[key] = scrubAnalyticsTree(item, depth + 1, budget);
  return out;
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
  return scrubAnalyticsTree(structuredClone(crumb)) as T;
}

/** Redact ticket links in every string Sentry would send, then drop ticket API fetches. */
export function scrubAnalyticsEvent<T extends AnalyticsEvent>(event: T): T {
  const next = structuredClone(event);
  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs.filter((crumb) => !isTicketApiFetch(crumb));
  }
  return scrubAnalyticsTree(next) as T;
}
