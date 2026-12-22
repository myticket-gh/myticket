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

const PUBLIC_TICKET_SEGMENTS = new Set(["example", "past", "used"]);

function redactPath(pathname: string): string {
  const parts = pathname.split("/");
  if (
    (parts[1] === "c" ||
      parts[1] === "pass" ||
      parts[1] === "gate" ||
      parts[1] === "refund-details" ||
      parts[1] === "tickets" ||
      parts[1] === "claim") &&
    parts.length > 2 &&
    parts[2] !== "" &&
    !PUBLIC_TICKET_SEGMENTS.has(parts[2] ?? "")
  ) {
    return `/${parts[1]}/[redacted]`;
  }
  return parts.map((part, index) => (index > 0 && SECRET_SEGMENT.test(part) ? "[redacted]" : part)).join("/");
}

export function isSecretTicketPath(pathname: string): boolean {
  return (
    pathname === "/c" ||
    pathname.startsWith("/c/") ||
    pathname.startsWith("/pass/") ||
    pathname.startsWith("/tickets/") ||
    pathname.startsWith("/claim/") ||
    pathname.startsWith("/gate/") ||
    pathname === "/refund-details" ||
    pathname.startsWith("/refund-details/")
  );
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
const EMAIL_KEY = /@/;
const PHONE_KEY = /(?:\+233\d{9})|(?:(?<!\d)0\d{9}(?!\d))/;
const SECRET_KEY = /^(?:token|code|magic|session|reference|ref|pass)$/i;

function sensitiveKey(key: string): boolean {
  if (SECRET_KEY.test(key) || EMAIL_KEY.test(key) || PHONE_KEY.test(key)) return true;
  TICKET_VALUE.lastIndex = 0;
  return TICKET_VALUE.test(key) || SECRET_SEGMENT.test(key);
}

function putScrubbed(out: Record<string, unknown>, key: string, value: unknown) {
  let name = sensitiveKey(key) ? "[redacted]" : key;
  if (name === "[redacted]") {
    let suffix = 1;
    while (Object.prototype.hasOwnProperty.call(out, name)) {
      suffix += 1;
      name = `[redacted].${suffix}`;
    }
  }
  out[name] = value;
}

/** Copy an event without throwing. Functions and cycles become a marker, never their source. */
function safeClone<T>(value: T): T {
  const seen = new WeakMap<object, unknown>();
  const walk = (input: unknown): unknown => {
    if (typeof input === "function" || typeof input === "symbol" || typeof input === "bigint") return "[unclonable]";
    if (input === null || typeof input !== "object") return input;
    const cached = seen.get(input);
    if (cached) return cached;
    if (input instanceof Date) return new Date(input.getTime());
    if (Array.isArray(input)) {
      const copy: unknown[] = [];
      seen.set(input, copy);
      for (const item of input) copy.push(walk(item));
      return copy;
    }
    const copy: Record<string, unknown> = {};
    seen.set(input, copy);
    for (const [key, item] of Object.entries(input)) copy[key] = walk(item);
    return copy;
  };
  try {
    return walk(value) as T;
  } catch {
    return { message: "[unclonable]" } as T;
  }
}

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
  for (const [key, item] of Object.entries(value)) putScrubbed(out, key, scrubAnalyticsTree(item, depth + 1, budget));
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
  return scrubAnalyticsTree(safeClone(crumb)) as T;
}

/** Redact ticket links in every string Sentry would send, then drop ticket API fetches. */
export function scrubAnalyticsEvent<T extends AnalyticsEvent>(event: T): T {
  const next = safeClone(event);
  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs.filter((crumb) => !isTicketApiFetch(crumb));
  }
  return scrubAnalyticsTree(next) as T;
}
