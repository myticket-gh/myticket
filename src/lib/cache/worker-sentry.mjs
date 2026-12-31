const SECRET_QUERY_KEYS = new Set(["token", "k", "code", "secret", "key", "sig"]);
const SECRET_PATH_RE = /^\/(?:t\/[^/]+|tickets\/[^/]+\/pass|refund-details\/[^/]+)/i;

/**
 * Parses a Sentry DSN into its Envelope ingest endpoint and auth header.
 * Returns null if the DSN is missing or malformed.
 */
export function parseSentryDsn(dsn) {
  if (!dsn || typeof dsn !== "string") return null;
  try {
    const url = new URL(dsn.trim());
    const publicKey = url.username;
    const segments = url.pathname.split("/").filter(Boolean);
    const projectId = segments.pop();
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) return null;
    const pathPrefix = segments.length > 0 ? `/${segments.join("/")}` : "";
    return {
      endpoint: `${url.protocol}//${url.host}${pathPrefix}/api/${projectId}/envelope/`,
      authHeader: `Sentry sentry_version=7, sentry_client=myticket-worker/1.0, sentry_key=${publicKey}`,
    };
  } catch {
    return null;
  }
}

/**
 * Scrubs secret ticket paths and sensitive query parameters before sending to Sentry.
 */
export function scrubServerUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (SECRET_PATH_RE.test(url.pathname)) {
      url.pathname = "/[redacted]";
      url.search = "";
      return url.toString();
    }
    for (const key of [...url.searchParams.keys()]) {
      if (SECRET_QUERY_KEYS.has(key.toLowerCase())) {
        url.searchParams.set(key, "[redacted]");
      }
    }
    return url.toString();
  } catch {
    return "[invalid-url]";
  }
}

function makeEventId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return "00000000000000000000000000000000";
}

/**
 * Lightweight, zero-dependency server-side Sentry capture for Cloudflare Worker
 * 5xx responses and uncaught exceptions. Never runs on the happy path (2xx/3xx/4xx)
 * and never throws.
 */
export async function captureWorkerErrorToSentry({
  dsn,
  environment = "staging",
  request,
  error,
  status = 500,
  fetchImpl = globalThis.fetch,
}) {
  const parsed = parseSentryDsn(dsn);
  if (!parsed || typeof fetchImpl !== "function") return false;

  const eventId = makeEventId();
  const sentAt = new Date().toISOString();
  const cleanUrl = request ? scrubServerUrl(request.url) : "[unknown]";
  const method = request?.method || "GET";

  const errObj = error instanceof Error ? error : null;
  const errorType = errObj?.name || (status >= 500 ? `WorkerHTTP${status}` : "WorkerError");
  const errorMessage =
    errObj?.message ||
    (typeof error === "string" && error) ||
    `Worker returned HTTP ${status} for ${method} ${cleanUrl}`;

  const payload = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment,
    server_name: "cloudflare-worker",
    request: {
      method,
      url: cleanUrl,
    },
    tags: {
      runtime: "cloudflare-worker",
      http_status: String(status),
    },
    exception: {
      values: [
        {
          type: errorType,
          value: errorMessage.slice(0, 500),
          ...(errObj?.stack
            ? {
                mechanism: { type: "generic", handled: true },
              }
            : {}),
        },
      ],
    },
    extra: errObj?.stack ? { stack: errObj.stack.slice(0, 2000) } : undefined,
  };

  const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn });
  const itemHeader = JSON.stringify({ type: "event" });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(payload)}`;

  try {
    const res = await fetchImpl(parsed.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": parsed.authHeader,
      },
      body,
    });
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}
