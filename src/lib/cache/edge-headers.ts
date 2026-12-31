import type { NextResponse } from "next/server";

export const PUBLIC_PAGE_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=300";
export const PRIVATE_NO_STORE = "private, no-store";

const EXACT_PUBLIC_PATHS = new Set([
  "/",
  "/events",
  "/help",
  "/find",
  "/privacy",
  "/terms",
  "/refunds",
  "/pricing",
  "/contact",
  "/cookies",
  "/faqs",
  "/featured",
  "/search",
  "/tap-to-sign-in",
  "/gate-scanner",
  "/gate/example",
  "/tickets/example",
]);

const SINGLE_SEGMENT_PUBLIC_RE = /^\/(?:e|hosts|category)\/[^/]+\/?$/;

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * Auth-aware public page cacheability check.
 * NEVER returns true when an auth cookie is present, for mutations,
 * for private event invite links (?k=), or for user-specific query flags.
 */
export function isCacheablePublicPage(
  method: string,
  pathname: string,
  searchParams: URLSearchParams,
  hasAuthCookie: boolean,
): boolean {
  if (hasAuthCookie) return false;
  if (method !== "GET" && method !== "HEAD") return false;
  if (
    searchParams.has("menu") ||
    searchParams.has("loggedOut") ||
    searchParams.has("k") ||
    searchParams.has("offline")
  ) {
    return false;
  }

  const normalized = normalizePath(pathname);
  if (EXACT_PUBLIC_PATHS.has(normalized)) return true;
  return SINGLE_SEGMENT_PUBLIC_RE.test(normalized);
}

export function applyCacheHeaders(
  response: NextResponse,
  options: { cacheablePublic: boolean; hasAuthCookie: boolean },
): NextResponse {
  // Non-2xx responses MUST never carry public cache headers.
  if (response.status < 200 || response.status >= 300) {
    response.headers.set("Cache-Control", PRIVATE_NO_STORE);
    response.headers.set("CDN-Cache-Control", PRIVATE_NO_STORE);
    return response;
  }

  if (options.hasAuthCookie) {
    response.headers.set("Cache-Control", PRIVATE_NO_STORE);
    response.headers.set("CDN-Cache-Control", PRIVATE_NO_STORE);
    return response;
  }

  if (options.cacheablePublic) {
    response.headers.set("Cache-Control", PUBLIC_PAGE_CACHE_CONTROL);
    response.headers.set("CDN-Cache-Control", PUBLIC_PAGE_CACHE_CONTROL);
    return response;
  }

  if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", PRIVATE_NO_STORE);
  }
  return response;
}
