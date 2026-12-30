import type { NextResponse } from "next/server";

export const HSTS_HEADER = "max-age=31536000; includeSubDomains";

export const PERMISSIONS_POLICY =
  "camera=(self), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://js.paystack.co https://*.posthog.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://maps.googleapis.com https://maps.gstatic.com https://*.paystack.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.paystack.co https://*.posthog.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://*.ingest.us.sentry.io https://challenges.cloudflare.com https://cloudflareinsights.com https://nominatim.openstreetmap.org",
  "frame-src 'self' https://challenges.cloudflare.com https://checkout.paystack.com https://js.paystack.co https://www.openstreetmap.org https://maps.google.com https://www.google.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.paystack.com",
  "frame-ancestors 'none'",
].join("; ");

export function applySecurityHeaders(response: NextResponse, isHttps: boolean): NextResponse {
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  response.headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  if (isHttps) {
    response.headers.set("Strict-Transport-Security", HSTS_HEADER);
  }
  return response;
}
